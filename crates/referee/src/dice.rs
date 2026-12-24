//! Random numbers that can be repeated.
//!
//! - Version: 1.0.3 (3 edits)
//! - Created by: Marek Babala
//! - Created: 2026-12-24 02:19 CST
//! - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
//! - Last edited: 2026-12-24 04:56 CST by Marek Babala (tested against the rolls of the original program)
//! - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
//!
//! Purpose: random numbers that anyone can repeat, so a result seen on the page can be checked.
//!
//! Inputs: a seed. The same seed always gives the same rolls.
//!
//! Outputs: whole numbers below a limit, and random mixes.
//!
//! Run: `cargo test -p referee dice`

use crate::{League, Mix, STOPS, TOP};

/// xoshiro128++, a small and fast generator by David Blackman and Sebastiano Vigna, who placed
/// it in the public domain. The starting numbers come from their companion, splitmix64.
pub struct Dice([u32; 4]);

impl Dice {
    /// Dice that start from this seed.
    pub fn new(seed: u64) -> Dice {
        let mut x = seed;
        let mut next = || {
            x = x.wrapping_add(0x9E37_79B9_7F4A_7C15);
            let mut z = x;
            z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
            z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
            z ^ (z >> 31)
        };
        let (a, b) = (next(), next());
        Dice([a as u32, (a >> 32) as u32, b as u32, (b >> 32) as u32])
    }

    #[inline]
    fn next(&mut self) -> u32 {
        let s = &mut self.0;
        let roll = s[0].wrapping_add(s[3]).rotate_left(7).wrapping_add(s[0]);
        let t = s[1] << 9;
        s[2] ^= s[0];
        s[3] ^= s[1];
        s[1] ^= s[2];
        s[0] ^= s[3];
        s[2] ^= t;
        s[3] = s[3].rotate_left(11);
        roll
    }

    /// A whole number from 0 up to, but not including, `n`.
    #[inline]
    pub fn below(&mut self, n: u32) -> u32 {
        ((self.next() as u64 * n as u64) >> 32) as u32
    }
}

impl League {
    /// A mix where every position of every fader is equally likely.
    #[inline]
    pub fn random_mix(&self, dice: &mut Dice) -> Mix {
        std::array::from_fn(|band| {
            if self.lowest(band) == 0 {
                dice.below(TOP as u32 + 1) as f32
            } else {
                dice.below(STOPS as u32) as f32 - TOP as f32
            }
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_rolls_are_those_of_the_original() {
        // Printed by the inventors' own program in C, https://prng.di.unimi.it, on 24 December 2026.
        let mut from_state = Dice([1, 2, 3, 4]);
        let mut from_seed = Dice::new(2026);
        for roll in [641, 1573767, 3222811527, 3517856514] {
            assert_eq!(from_state.next(), roll);
        }
        for roll in [3122945320, 2893036130, 858954509, 2049011758] {
            assert_eq!(from_seed.next(), roll);
        }
    }

    #[test]
    fn every_number_comes_up_equally_often() {
        let mut dice = Dice::new(1);
        let mut seen = [0_i32; STOPS];
        for _ in 0..STOPS * 10_000 {
            seen[dice.below(STOPS as u32) as usize] += 1;
        }
        // Chance alone moves each count by about 100. Five times that would be suspicious.
        assert!(seen.iter().all(|count| (count - 10_000).abs() < 500));
    }
}
