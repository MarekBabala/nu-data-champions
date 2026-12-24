//! The doorway to JavaScript. Every function here is one the web page can call.
//!
//! - Version: 1.2.0 (2 edits)
//! - Created by: Marek Babala
//! - Created: 2026-12-24 02:18 CST
//! - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
//! - Last edited: 2026-12-24 04:56 CST by Marek Babala (an error says its reason in the console of the browser)
//! - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
//!
//! Purpose: the only door between the web page and the physics.
//!
//! Inputs: from JavaScript: the size of the floor, a seed, blocks, pushes, calls to come back, and the time
//! since the last frame.
//!
//! Outputs: how many blocks still move. The matrices stay in memory, at the address `matrices_ptr` gives.
//!
//! Run: `scripts/build-wasm.sh tumbler`, then open the page
//!
//! Calls across this doorway are cheap but not free, so the page makes one call per frame
//! (`advance`) and then reads all the results straight out of memory.

use crate::{Mood, Pile};
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
extern "C" {
    /// `console.error` in JavaScript.
    #[wasm_bindgen(js_namespace = console)]
    fn error(message: &str);
}

/// Runs by itself when the browser has loaded this program. From then on, if something here has to stop
/// (Rust says it "panics"), the reason stands in the browser's console and not just "unreachable".
#[wasm_bindgen(start)]
fn explain_yourself() {
    std::panic::set_hook(Box::new(|reason| error(&reason.to_string())));
}

/// The tumbler, as JavaScript sees it: one pile of blocks.
#[wasm_bindgen]
pub struct Tumbler {
    pile: Pile,
}

#[wasm_bindgen]
impl Tumbler {
    /// A floor of this size, centred on zero. `seed` decides how the towers will fall.
    #[wasm_bindgen(constructor)]
    pub fn new(width: f32, depth: f32, seed: u32) -> Tumbler {
        Tumbler {
            pile: Pile::new(width, depth, seed),
        }
    }

    /// Adds a block (centre, then width, height and depth) that hangs still until it is knocked over.
    pub fn add_block(&mut self, x: f32, y: f32, z: f32, w: f32, h: f32, d: f32) -> usize {
        self.pile.add_block([x, y, z], [w, h, d])
    }

    /// Knocks over `count` blocks starting at `first`. `goat` is the dial, 0 to 11.
    pub fn knock_over(&mut self, first: usize, count: usize, push_x: f32, push_z: f32, goat: f32) {
        self.pile
            .knock_over(first, count, [push_x, push_z], Mood::at(goat));
    }

    /// Calls `count` blocks back to where they stood, starting at `first`.
    pub fn stand_up(&mut self, first: usize, count: usize) {
        self.pile.stand_up(first, count);
    }

    /// Lets time pass. Returns how many blocks are still moving.
    pub fn advance(&mut self, seconds: f32) -> usize {
        self.pile.advance(seconds)
    }

    /// Where the matrices live in this module's memory: 16 floats per block.
    pub fn matrices_ptr(&self) -> *const f32 {
        self.pile.matrices().as_ptr()
    }
}
