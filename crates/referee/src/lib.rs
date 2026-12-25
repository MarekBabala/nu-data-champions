//! The referee: the only place in this project where a winner is made.
//!
//! - Version: 1.3.0 (4 edits)
//! - Created by: Marek Babala
//! - Created: 2026-12-24 02:19 CST
//! - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
//! - Last edited: 2026-12-25 03:54 CST by Marek Babala (names the draw and the parts of a bracket)
//! - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
//!
//! Purpose: the front door of the referee. It names the parts, sets the size of the game (18 schools, ten
//! measures, faders from -11 to 11) and says what other programs may use.
//!
//! Inputs: nothing by itself. The parts take a table of 18 x 10 numbers and a mix of ten fader positions.
//!
//! Outputs: the types and functions named under `pub use` below.
//!
//! Run: `cargo test -p referee`
//!
//! # The game in five steps
//!
//! 1. A **mix** is ten fader positions, like the sliders on a stereo equalizer. Up means "more of
//!    this is better", down means "less is better", and zero in the middle means "I don't care".
//! 2. A **duel** compares two schools, one measure at a time. The school on the side the fader
//!    asks for takes that measure's points. The points are how far the fader is pushed.
//! 3. A **season** is 153 duels: every school against every other school.
//! 4. A **draw** puts the 18 schools on a sheet by lot, and a **bracket** plays down to one champion.
//!    If a knockout game is tied, the school with the better season goes through. Where chance should
//!    have no part, the season can decide who stands where.
//! 5. Because all this takes about a microsecond, we can **search**: who would win if this
//!    fader moved one notch, or in a million mixes picked at random?
//!
//! # Where to find it
//!
//! | file         | job                                                             |
//! |--------------|-----------------------------------------------------------------|
//! | `league.rs`  | who has more of what: every pair of schools, every measure       |
//! | `duel.rs`    | one match, told measure by measure                              |
//! | `season.rs`  | 153 duels and the seeds that come out of them                   |
//! | `draw.rs`    | who stands where on the sheet, by lot                           |
//! | `bracket.rs` | 17 knockout games down to a champion                            |
//! | `search.rs`  | playing thousands or millions of tournaments to answer a question |
//! | `dice.rs`    | random numbers that can be repeated                             |
//! | `web.rs`     | the doorway to JavaScript                                       |
//!
//! Almost everything here is something a `League` can do. In Rust, the functions of one type need not
//! stand in one place: each file adds its own in a block that starts with `impl League`. So `league.rs`
//! says what a league is, and the files after it say, one by one, what it can do.
//!
//! Try it without a browser:
//!
//! ```text
//! cargo run -p referee --example one_match
//! ```

// The compiler warns us when something that other programs may use is not explained.
#![warn(missing_docs)]

mod bracket;
mod dice;
mod draw;
mod duel;
mod league;
mod search;
mod season;
mod web;

pub use bracket::{GAMES, Game, Lines, Reason};
pub use dice::Dice;
pub use draw::draw;
pub use duel::{Duel, Round, TippingPoint};
pub use league::League;
pub use search::{Crowd, Landscape, Titles};
pub use season::Season;
pub use web::Referee;

/// The Big Ten has eighteen schools.
pub const SCHOOLS: usize = 18;
/// Ten measures. Finally, ten of something.
pub const BANDS: usize = 10;
/// Every school meets every other school once: 18 x 17 / 2.
pub const PAIRS: usize = SCHOOLS * (SCHOOLS - 1) / 2;
/// The faders go to eleven.
pub const TOP: i32 = 11;
/// Positions on one fader, from -11 to 11.
pub const STOPS: usize = 2 * TOP as usize + 1;
/// "No champion": every fader is at zero, so nobody has said what matters.
pub const NOBODY: u8 = 255;

/// Ten fader positions.
pub type Mix = [f32; BANDS];

/// All the points that can be won in one duel under this mix.
pub fn stake(mix: &Mix) -> f32 {
    mix.iter().map(|fader| fader.abs()).sum()
}
