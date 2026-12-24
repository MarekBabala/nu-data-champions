//! The tumbler: makes blocks fall over, bounce and come to rest.
//!
//! - Version: 1.0.1 (1 edit)
//! - Created by: Marek Babala
//! - Created: 2026-12-24 02:18 CST
//! - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
//! - Last edited: 2026-12-24 04:56 CST by Marek Babala (the compiler asks for missing explanations)
//! - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
//!
//! Purpose: the front door of the tumbler. It says what the physics is for, and what it must never know.
//!
//! Inputs: nothing by itself. The parts take blocks, a push and a position of the goat dial.
//!
//! Outputs: `Pile`, `Mood` and `Tumbler`.
//!
//! Run: `cargo test -p tumbler`
//!
//! This crate never sees a school, a number or a score. It is handed blocks and told which
//! ones to knock over. That is on purpose. The referee (the other crate) decides who wins,
//! and nothing that happens in here can change it.
//!
//! Read it in this order:
//!
//! | file      | job                                                            |
//! |-----------|----------------------------------------------------------------|
//! | `dial.rs` | the goat dial: how silly should the falling be, from 0 to 11?   |
//! | `pile.rs` | the physics world: a floor, and blocks that can be knocked over |
//! | `web.rs`  | the doorway to JavaScript                                      |
//!
//! Try it without a browser:
//!
//! ```text
//! cargo run -p tumbler --example knock_over
//! ```

// The compiler warns us when something that other programs may use is not explained.
#![warn(missing_docs)]

mod dial;
mod pile;
mod web;

pub use dial::Mood;
pub use pile::{FLOATS_PER_BLOCK, Pile};
pub use web::Tumbler;
