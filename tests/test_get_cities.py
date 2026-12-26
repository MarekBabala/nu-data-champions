"""Tests for scripts/get_cities.py: the right city is named and found, and a wrong answer stops the script.

Version:          1.0.0 (0 edits)
Created by:       Marek Babala
Created:          2026-12-25 17:08 CST
Created with:     Claude Sonnet 5.5 (LLM version claude-sonnet-5-5), thinking effort not reported
Last edited:      2026-12-25 17:08 CST by Marek Babala (created)
Last edited with: Claude Sonnet 5.5 (LLM version claude-sonnet-5-5), thinking effort not reported

Purpose:  the Census names a city in three different ways: "Nashville-Davidson--Murfreesboro--Franklin, TN" in the
          estimates, "Nashville-Davidson metropolitan government (balance)" in the Gazetteer, and "Nashville" on the
          map. There are 17 places called Washington. A mistake here puts a label on the wrong city, and nobody sees it.
Inputs:   small tables made up here, with real names and real rows of the Gazetteer of 2026 as examples. Nobody is
          asked on the internet.
Outputs:  a pass or a fail for each test; exit 1 if any fail.
Run:      uv run python -m unittest discover -s tests
"""

import io
import sys
import unittest
import zipfile
from contextlib import redirect_stdout
from email.message import Message
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import mock
from urllib.error import HTTPError

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import get_cities as cities  # noqa: E402
import get_federal_numbers as federal  # noqa: E402

PEOPLE = federal.PEOPLE
TOP = "USPS|GEOID|GEOIDFQ|ANSICODE|NAME|LSAD|FUNCSTAT|ALAND|AWATER|ALAND_SQMI|AWATER_SQMI|INTPTLAT|INTPTLONG"


def spot(state: str, geoid: str, name: str, lat: str, lon: str) -> dict[str, str]:
    """A place of the Gazetteer, with the columns that we read."""
    return {"USPS": state, "GEOID": geoid, "NAME": name, "INTPTLAT": lat, "INTPTLONG": lon}


# Real rows of the Gazetteer of 2026.
PLACES = [
    spot("AR", "0573370", "Washington city", "33.772882", "-93.683293"),
    spot("DC", "1150000", "Washington city", "38.904243", "-77.016524"),
    spot("GA", "1380704", "Washington city", "33.735236", "-82.74227"),
    spot("IN", "1836003", "Indianapolis city (balance)", "39.776664", "-86.145935"),
    spot("KY", "2148000", "Louisville city", "38.224692", "-85.741067"),
    spot("KY", "2148006", "Louisville/Jefferson County metro government (balance)", "38.165376", "-85.647377"),
    spot("NC", "3775000", "Winston-Salem city", "36.102863", "-80.260829"),
    spot("NY", "3651000", "New York city", "40.662712", "-73.938677"),
    spot("TN", "4752006", "Nashville-Davidson metropolitan government (balance)", "36.172178", "-86.784602"),
    spot("OR", "4159000", "Portland city", "45.536951", "-122.649971"),
    spot("ME", "2360545", "Portland city", "43.633157", "-70.185305"),
]


def area(
    code: str, name: str, people: int, kind: str = "Metropolitan Statistical Area", division: str = ""
) -> dict[str, str]:
    return {"CBSA": code, "MDIV": division, "STCOU": "", "LSAD": kind, "NAME": name, PEOPLE: str(people)}


def one_metro(
    code: str, name: str, parts: tuple[int, int], state: str = "47"
) -> tuple[list[dict[str, str]], list[dict[str, str]]]:
    """A metro area of two counties, in Tennessee unless the state number says another, and the table of counties that
    says how many people live in each."""
    counties = [{"STATE": state, "COUNTY": f"00{number}", PEOPLE: str(count)} for number, count in enumerate(parts, 1)]
    rows = [area(code, name, sum(parts))] + [
        {
            "CBSA": code,
            "MDIV": "",
            "STCOU": f"{state}{row['COUNTY']}",
            "LSAD": "County or equivalent",
            "NAME": "A",
            PEOPLE: row[PEOPLE],
        }
        for row in counties
    ]
    return rows, counties


def archive(text: str | bytes, name: str = "2026_Gaz_place_national.txt") -> bytes:
    packed = io.BytesIO()
    with zipfile.ZipFile(packed, "w") as files:
        files.writestr(name, text)
    return packed.getvalue()


class Names(unittest.TestCase):
    def test_the_first_city_of_a_title_and_its_state(self) -> None:
        for title, last, state in (
            ("New York-Newark-Jersey City, NY-NJ", "New York", "NY"),
            ("St. Louis, MO-IL", "St. Louis", "MO"),
            ("Washington-Arlington-Alexandria, DC-VA-MD-WV", "Washington", "DC"),
            ("Minneapolis-St. Paul-Bloomington, MN-WI", "Minneapolis", "MN"),
        ):
            with self.subTest(title):
                names, where = cities.principal(title)
                self.assertEqual((names[-1], where), (last, state))

    def test_two_hyphens_keep_a_city_whole_that_has_one(self) -> None:
        self.assertEqual(
            cities.principal("Nashville-Davidson--Murfreesboro--Franklin, TN"), (["Nashville-Davidson"], "TN")
        )
        self.assertEqual(
            cities.principal("Louisville/Jefferson County, KY-IN"), (["Louisville/Jefferson County"], "KY")
        )

    def test_one_hyphen_may_belong_to_the_city(self) -> None:
        # The longest name comes first, so Winston-Salem is not cut to Winston.
        names, state = cities.principal("Winston-Salem, NC")
        self.assertEqual((names, state), (["Winston-Salem", "Winston"], "NC"))
        names, _ = cities.principal("New York-Newark-Jersey City, NY-NJ")
        self.assertEqual(names, ["New York-Newark-Jersey City", "New York-Newark", "New York"])

    def test_a_title_without_states_is_refused(self) -> None:
        with self.assertRaisesRegex(ValueError, "states"):
            cities.principal("New York")

    def test_the_legal_words_of_a_place_fall_away(self) -> None:
        for name, plain in (
            ("New York city", "New York"),
            ("St. Louis city", "St. Louis"),
            ("Indianapolis city (balance)", "Indianapolis"),
            ("Kansas City city", "Kansas City"),
            ("Nashville-Davidson metropolitan government (balance)", "Nashville-Davidson"),
            ("Louisville/Jefferson County metro government (balance)", "Louisville/Jefferson County"),
            ("Lexington-Fayette urban county", "Lexington-Fayette"),
            ("Urban Honolulu CDP", "Urban Honolulu"),
        ):
            with self.subTest(name):
                self.assertEqual(cities.plain(name), plain)

    def test_a_city_is_named_as_people_say_it(self) -> None:
        for name, said in (
            ("New York city", "New York"),
            ("Washington city", "Washington"),
            ("Indianapolis city (balance)", "Indianapolis"),
            ("Winston-Salem city", "Winston-Salem"),  # no county in it: the hyphen stays
            ("Nashville-Davidson metropolitan government (balance)", "Nashville"),
            ("Louisville/Jefferson County metro government (balance)", "Louisville"),
            ("Lexington-Fayette urban county", "Lexington"),
        ):
            with self.subTest(name):
                self.assertEqual(cities.said(name), said)


class Places(unittest.TestCase):
    def test_washington_is_the_one_in_the_state_of_the_title(self) -> None:
        names, state = cities.principal("Washington-Arlington-Alexandria, DC-VA-MD-WV")
        self.assertEqual(cities.place(names, state, PLACES)["GEOID"], "1150000")
        self.assertEqual(cities.place(["Washington"], "GA", PLACES)["GEOID"], "1380704")

    def test_portland_in_oregon_is_not_portland_in_maine(self) -> None:
        names, state = cities.principal("Portland-Vancouver-Hillsboro, OR-WA")
        self.assertEqual(cities.place(names, state, PLACES)["GEOID"], "4159000")

    def test_a_joint_government_is_found_by_the_name_that_the_title_gives(self) -> None:
        # The old city of Louisville is still in the table, with the same first word. The title names the other one.
        names, state = cities.principal("Louisville/Jefferson County, KY-IN")
        self.assertEqual(cities.place(names, state, PLACES)["GEOID"], "2148006")
        names, state = cities.principal("Nashville-Davidson--Murfreesboro--Franklin, TN")
        self.assertEqual(cities.place(names, state, PLACES)["GEOID"], "4752006")

    def test_the_longest_name_wins(self) -> None:
        names, state = cities.principal("Winston-Salem, NC")
        self.assertEqual(cities.place(names, state, PLACES)["GEOID"], "3775000")

    def test_a_missing_or_doubled_place_stops(self) -> None:
        with self.assertRaisesRegex(ValueError, "no place in OH called Washington"):
            cities.place(["Washington"], "OH", PLACES)
        with self.assertRaisesRegex(ValueError, "2 places in AR are called Washington"):
            cities.place(["Washington"], "AR", [*PLACES, spot("AR", "0599999", "Washington town", "34", "-93")])

    def test_a_position_has_four_decimals_and_lies_in_the_48_states(self) -> None:
        self.assertEqual(cities.position(PLACES[7]), ("40.6627", "-73.9387"))
        self.assertEqual(cities.position(spot("NY", "1", "Round", "40.5", "-74")), ("40.5000", "-74.0000"))
        # A minus sign that went missing, and Alaska.
        for lat, lon in (("40.66", "73.93"), ("61.2", "-149.9")):
            with self.assertRaisesRegex(ValueError, "not in the 48 states"):
                cities.position(spot("NY", "1", "Nowhere", lat, lon))

    def test_a_latitude_outside_the_48_states_is_refused_when_the_longitude_fits(self) -> None:
        # Calgary lies north of the border and Mexico City far south of it, both between the coasts.
        for name, lat, lon in (("Calgary", "51.0447", "-114.0719"), ("Mexico City", "19.4326", "-99.1332")):
            with self.subTest(name), self.assertRaisesRegex(ValueError, f"{name}.*not in the 48 states"):
                cities.position(spot("NY", "1", name, lat, lon))
        self.assertEqual(cities.position(spot("CO", "1", "Denver", "39.7392", "-104.9903")), ("39.7392", "-104.9903"))


class Gazetteer(unittest.TestCase):
    def test_a_table_cut_at_bars_becomes_rows(self) -> None:
        real = "DC|1150000|1600000US1150000|02390665|Washington city|25|N|158318974|18707004|61.127|7.223"
        real += "|38.904243|-77.016524"
        text = f"{TOP}\n{real}\n"
        (row,) = cities.gazetteer_rows(archive(text))
        self.assertEqual(
            (row["USPS"], row["NAME"], row["INTPTLAT"], row["INTPTLONG"]),
            ("DC", "Washington city", "38.904243", "-77.016524"),
        )

    def test_spaces_behind_a_column_name_do_not_hide_it(self) -> None:
        # Older files wrote "INTPTLONG   " with spaces.
        text = f"{TOP}   \nDC|1150000|x|x|Washington city|25|N|1|1|1|1|38.9|-77.0   \n"
        (row,) = cities.gazetteer_rows(archive(text))
        self.assertEqual(row["INTPTLONG"], "-77.0")

    def test_a_table_that_is_not_what_it_seems_is_refused(self) -> None:
        with self.assertRaisesRegex(ValueError, "no column INTPTLAT"):
            cities.gazetteer_rows(archive("USPS|GEOID|NAME|INTPTLONG\nDC|1|Washington city|-77.0\n"))
        with self.assertRaisesRegex(ValueError, "one text table"):
            cities.gazetteer_rows(archive(TOP + "\n", "2026_Gaz_place_national.csv"))
        with self.assertRaises(ValueError):  # a file in Latin-1, not UTF-8
            cities.gazetteer_rows(
                archive(f"{TOP}\nCO|1|x|x|Ca\xf1on City city|25|A|1|1|1|1|38.4|-105.2\n".encode("latin-1"))
            )
        with self.assertRaisesRegex(ValueError, "wrong number of columns"):
            cities.gazetteer_rows(archive(f"{TOP}\nDC|1|Washington city\n"))

    def test_a_file_that_is_far_too_large_is_refused(self) -> None:
        with mock.patch.object(cities, "LARGEST", 5), self.assertRaisesRegex(ValueError, "would unpack"):
            cities.gazetteer_rows(archive(TOP + "\n"))

    def test_the_address_has_the_year_twice(self) -> None:
        self.assertEqual(
            cities.gazetteer_address(2026),
            "https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2026_Gazetteer/2026_Gaz_place_national.zip",
        )


class Choice(unittest.TestCase):
    AREAS = [
        area("1", "Alpha, IL", 100),
        area("2", "Beta-Gamma, TX", 90),
        area("3", "Urban Honolulu, HI", 95),  # bigger than Beta, but not in the 48 states
        area("4", "San Juan-Bayamon-Caguas, PR", 99),
        area("5", "Delta, CA", 80),
        area("6", "Small Town, OH", 300, kind="Micropolitan Statistical Area"),
        area("1", "Alpha, IL", 60, kind="Metropolitan Division", division="11"),
        area("1", "Alpha, IL", 10, kind="County or equivalent"),
    ]

    def test_the_biggest_in_the_48_states_come_first(self) -> None:
        with mock.patch.object(cities, "HOW_MANY", 2):
            self.assertEqual([row["CBSA"] for row in cities.biggest(self.AREAS)], ["1", "2"])

    def test_the_biggest_come_first_whatever_the_order_of_the_file(self) -> None:
        # The file of the Census lists them by name. A tie inside the choice goes by the number of the area.
        tied = [*self.AREAS, area("7", "Epsilon, CA", 90)]
        with mock.patch.object(cities, "HOW_MANY", 3):
            self.assertEqual([row["CBSA"] for row in cities.biggest(tied[::-1])], ["1", "2", "7"])

    def test_two_areas_that_are_equally_big_at_the_edge_are_not_picked_between(self) -> None:
        tied = [*self.AREAS, area("7", "Epsilon, CA", 90)]
        with mock.patch.object(cities, "HOW_MANY", 2), self.assertRaisesRegex(ValueError, "equally big"):
            cities.biggest(tied)
        with mock.patch.object(cities, "HOW_MANY", 3):  # the tie is inside, and the 40th has no equal: fine
            self.assertEqual([row["CBSA"] for row in cities.biggest(tied)], ["1", "2", "7"])

    def test_too_few_areas_stop(self) -> None:
        with mock.patch.object(cities, "HOW_MANY", 4), self.assertRaisesRegex(ValueError, "more than 4 metro areas"):
            cities.biggest(self.AREAS)

    def test_forty_cities_is_the_rule(self) -> None:
        self.assertEqual(cities.HOW_MANY, 40)


class Rows(unittest.TestCase):
    def test_a_row_says_what_it_is_and_where_it_comes_from(self) -> None:
        metros, counties = one_metro("34980", "Nashville-Davidson--Murfreesboro--Franklin, TN", (700, 300))
        row = cities.city(metros[0], metros, counties, PLACES)
        self.assertEqual(row[:5], ["Nashville", "TN", "1000", "36.1722", "-86.7846"])
        self.assertIn("US Census Bureau", row[5])
        self.assertEqual(
            row[6],
            "metro area Nashville-Davidson--Murfreesboro--Franklin TN CBSA 34980; place "
            "Nashville-Davidson metropolitan government (balance) TN GEOID 4752006",
        )
        self.assertEqual(row[7], f"{federal.METROS} {cities.gazetteer_address(cities.YEAR)}")
        self.assertTrue(all(address.startswith("https://") for address in row[7].split(" ")))

    def test_an_estimate_that_differs_from_its_counties_stops(self) -> None:
        metros, counties = one_metro("34980", "Nashville-Davidson--Murfreesboro--Franklin, TN", (700, 300))
        counties[1][PEOPLE] = "301"
        with self.assertRaisesRegex(ValueError, "1000 people as printed, but 1001"):
            cities.city(metros[0], metros, counties, PLACES)

    def test_the_table_has_eight_columns_and_no_comma_inside_a_cell(self) -> None:
        metros, counties = one_metro("34980", "Nashville-Davidson--Murfreesboro--Franklin, TN", (700, 300))
        with mock.patch.object(cities, "HOW_MANY", 1), mock.patch.object(cities, "biggest", return_value=metros[:1]):
            lines = cities.table(metros, counties, PLACES).splitlines()
        self.assertEqual(lines[0], "city,state,people,lat,lon,source,where,url")
        self.assertEqual(len(lines), 2)
        self.assertEqual(lines[1].count(","), 7)
        self.assertIn("metro area Nashville-Davidson--Murfreesboro--Franklin TN CBSA 34980;", lines[1])

    def test_the_table_lists_the_cities_biggest_first(self) -> None:
        small = one_metro("31140", "Louisville/Jefferson County, KY-IN", (400, 200), state="21")
        middle = one_metro("38900", "Portland-Vancouver-Hillsboro, OR-WA", (500, 300), state="41")
        big = one_metro("34980", "Nashville-Davidson--Murfreesboro--Franklin, TN", (700, 300))
        # The file has them from small to big, and the third one is cut off.
        metros = small[0] + middle[0] + big[0]
        counties = small[1] + middle[1] + big[1]
        with mock.patch.object(cities, "HOW_MANY", 2):
            lines = cities.table(metros, counties, PLACES).splitlines()
        cells = [line.split(",") for line in lines[1:]]
        self.assertEqual(
            [(cell[0], cell[1], cell[2]) for cell in cells], [("Nashville", "TN", "1000"), ("Portland", "OR", "800")]
        )

    def test_a_comma_in_a_cell_would_move_every_cell_behind_it(self) -> None:
        metros, counties = one_metro("34980", "Nashville-Davidson--Murfreesboro--Franklin, TN", (700, 300))
        places = [spot("TN", "47,52006", "Nashville-Davidson metropolitan government (balance)", "36.17", "-86.78")]
        with mock.patch.object(cities, "biggest", return_value=metros[:1]), self.assertRaisesRegex(ValueError, "comma"):
            cities.table(metros, counties, places)


class Check(unittest.TestCase):
    def test_the_same_table_differs_in_nothing_and_a_changed_number_shows(self) -> None:
        old = "city,people\nChicago,9434123\nBoston,5034221\n"
        self.assertEqual(cities.differences(old, old), [])
        shown = "\n".join(cities.differences(old, old.replace("9434123", "9434124")))
        self.assertIn("-Chicago,9434123", shown)
        self.assertIn("+Chicago,9434124", shown)
        self.assertNotIn("Boston", shown)

    def test_a_later_gazetteer_is_noticed_where_the_census_does_not_say_404(self) -> None:
        with mock.patch("urllib.request.urlopen"):
            self.assertTrue(cities.newer_gazetteer(2027))
        gone = HTTPError("https://example.org", 404, "Not Found", Message(), None)
        self.addCleanup(gone.close)
        with mock.patch("urllib.request.urlopen", side_effect=gone):
            self.assertFalse(cities.newer_gazetteer(2027))
        broken = HTTPError("https://example.org", 503, "Unavailable", Message(), None)
        self.addCleanup(broken.close)
        with mock.patch("urllib.request.urlopen", side_effect=broken), self.assertRaises(HTTPError):
            cities.newer_gazetteer(2027)

    def test_check_says_what_is_out_of_date_and_exits_with_1(self) -> None:
        with TemporaryDirectory() as folder:
            here = Path(folder) / "cities.csv"
            here.write_text("city,people\nChicago,1\n", encoding="utf-8")
            with (
                mock.patch.object(cities, "OUT", here),
                mock.patch.object(cities, "census_table", return_value="city,people\nChicago,2\n"),
                mock.patch.object(cities, "newer_gazetteer", return_value=False),
            ):
                said = io.StringIO()
                with redirect_stdout(said):
                    code = cities.main(["--check"])
                self.assertEqual(code, 1)
                self.assertIn("Out of date", said.getvalue())
                here.write_text("city,people\nChicago,2\n", encoding="utf-8")
                said = io.StringIO()
                with redirect_stdout(said):
                    code = cities.main(["--check"])
                self.assertEqual((code, said.getvalue().strip()), (0, "The 40 cities say what the Census says"))

    def test_check_also_fails_when_a_newer_gazetteer_is_out(self) -> None:
        with TemporaryDirectory() as folder:
            here = Path(folder) / "cities.csv"
            here.write_text("city,people\nChicago,2\n", encoding="utf-8")
            with (
                mock.patch.object(cities, "OUT", here),
                mock.patch.object(cities, "census_table", return_value="city,people\nChicago,2\n"),
                mock.patch.object(cities, "newer_gazetteer", return_value=True),
                redirect_stdout(io.StringIO()) as said,
            ):
                code = cities.main(["--check"])
        self.assertEqual(code, 1)
        self.assertIn(f"The Gazetteer of {cities.YEAR + 1} is out", said.getvalue())

    def test_the_script_writes_the_table_where_it_belongs(self) -> None:
        with TemporaryDirectory() as folder:
            here = Path(folder) / "cities.csv"
            with (
                mock.patch.object(cities, "OUT", here),
                mock.patch.object(cities, "census_table", return_value="city,people\nChicago,2\n"),
                redirect_stdout(io.StringIO()),
            ):
                self.assertEqual(cities.main([]), 0)
            self.assertEqual(here.read_text(encoding="utf-8"), "city,people\nChicago,2\n")

    def test_an_argument_that_it_does_not_know_stops_it(self) -> None:
        with redirect_stdout(io.StringIO()) as said:
            self.assertEqual(cities.main(["--fix"]), 2)
        self.assertIn("only --check", said.getvalue())


if __name__ == "__main__":
    unittest.main()
