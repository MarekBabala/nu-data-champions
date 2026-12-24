//! Builds a tower, knocks it over at a few settings of the goat dial, and says what happened.
//!
//! - Version: 1.0.1 (1 edit)
//! - Created by: Marek Babala
//! - Created: 2026-12-24 02:18 CST
//! - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
//! - Last edited: 2026-12-24 02:57 CST by Marek Babala (the run command stood there twice)
//! - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
//!
//! Purpose: shows what the goat dial does, without a browser.
//!
//! Inputs: nothing. The tower and the dial settings are written in this file.
//!
//! Outputs: a small table on the screen: how long each fall takes, and where the blocks end up.
//!
//! Run: `cargo run -p tumbler --example knock_over`
//!
//! Things to try: a taller tower (change BLOCKS), a sideways push, or a dial of 11.

use tumbler::{Mood, Pile};

const BLOCKS: usize = 20;

fn main() {
    println!("dial   settles after   highest block   lowest block");
    for dial in [1.0, 3.0, 5.0, 7.0, 9.0, 11.0] {
        let mut pile = Pile::new(24.0, 12.0, 7);
        for i in 0..BLOCKS {
            pile.add_block([0.0, 0.15 + i as f32 * 0.3, 0.0], [0.9, 0.28, 0.9]);
        }
        pile.knock_over(0, BLOCKS, [1.0, 0.2], Mood::at(dial));

        let mut seconds = 0.0;
        while pile.advance(1.0 / 60.0) > 0 && seconds < 60.0 {
            seconds += 1.0 / 60.0;
        }
        let (low, high) = pile.heights();
        let fell_off = if low < -1.0 {
            "   (some fell off the board)"
        } else {
            ""
        };
        println!("{dial:>4}   {seconds:>8.1} s   {high:>9.2} m   {low:>10.2} m{fell_off}");
    }
}
