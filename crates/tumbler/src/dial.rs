//! The goat dial.
//!
//! - Version: 1.0.1 (1 edit)
//! - Created by: Marek Babala
//! - Created: 2026-12-24 02:18 CST
//! - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
//! - Last edited: 2026-12-24 04:56 CST by Marek Babala (clearer names, and what bounce really means)
//! - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
//!
//! Purpose: gives all the silliness one knob, so it can be turned down as easily as up.
//!
//! Inputs: a dial position from 0 to 11.
//!
//! Outputs: a `Mood`: how strong gravity, bounce, shove and spin are.
//!
//! Run: `cargo test -p tumbler dial`
//!
//! One knob, 0 to 11, that turns "how silly?" into physics settings. It changes how a losing
//! tower falls. It cannot change which tower loses.

/// The physics settings behind one position of the dial.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Mood {
    /// How hard things are pulled down, in metres per second squared. Earth is 9.81.
    pub gravity: f32,
    /// How springy a block is: 0 is a sandbag, 1 gives back all the speed it came with. The floor is
    /// not springy at all, so against the floor only half of this counts.
    pub bounce: f32,
    /// Speed of the shove that starts the fall, in metres per second.
    pub shove: f32,
    /// How fast blocks may start spinning, in radians per second.
    pub spin: f32,
}

impl Mood {
    /// Settings for a dial position. Anything outside 0..=11 is pulled back to the nearest end.
    pub fn at(dial: f32) -> Mood {
        // How far the dial is turned, from 0 to 1.
        let turned = (dial / 11.0).clamp(0.0, 1.0);
        // `calm` is what level 0 feels like, `goat` is what level 11 feels like.
        let mix = |calm: f32, goat: f32| calm + (goat - calm) * turned;
        Mood {
            // Real gravity for most of the dial, then the last few notches drift towards the Moon.
            gravity: 9.81 * (1.0 - 0.72 * ((turned - 0.7) / 0.3).clamp(0.0, 1.0)),
            bounce: mix(0.05, 0.86),
            // Even a polite push has to slide a block off the one below it, which takes about
            // 2 m/s. Squaring the rest keeps the lower half of the dial calm.
            shove: 2.4 + 9.0 * turned * turned,
            spin: 0.4 + 15.0 * turned * turned,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_notch_is_sillier_than_the_one_before() {
        for dial in 0..11 {
            let (now, next) = (Mood::at(dial as f32), Mood::at(dial as f32 + 1.0));
            assert!(next.bounce > now.bounce);
            assert!(next.shove > now.shove);
            assert!(next.spin > now.spin);
            assert!(next.gravity <= now.gravity);
        }
    }

    #[test]
    fn the_dial_stops_at_both_ends() {
        assert_eq!(Mood::at(-5.0), Mood::at(0.0));
        assert_eq!(Mood::at(99.0), Mood::at(11.0));
    }
}
