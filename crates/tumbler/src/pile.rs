//! The physics world: one floor, and blocks that stand still until someone knocks them over.
//!
//! - Version: 1.1.1 (2 edits)
//! - Created by: Marek Babala
//! - Created: 2026-12-24 02:18 CST
//! - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
//! - Last edited: 2026-12-24 04:56 CST by Marek Babala (a tower pushed only a moment ago can be picked up, and near seeds fall differently)
//! - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
//!
//! Purpose: holds the physics world, so that nothing else has to know how falling works.
//!
//! Inputs: where each block is and how big, which blocks to push and which way, a `Mood`, which blocks to
//! call back, and time.
//!
//! Outputs: one 4 x 4 matrix per block, ready for the graphics card, and how many blocks still move.
//!
//! Run: `cargo test -p tumbler pile`
//!
//! The hard part (collisions, stacking, friction) is done by Rapier, an open-source physics
//! library written in Rust. This file only sets the scene and keeps the results in one flat
//! list that the graphics card can read directly.

use crate::dial::Mood;
use rapier3d::prelude::*;

/// Each block is written out as a 4 x 4 matrix: where it is, how it is turned, how big it is.
pub const FLOATS_PER_BLOCK: usize = 16;

/// The simulation always moves in steps of this length, whatever the screen's refresh rate.
const STEP: f32 = 1.0 / 60.0;
/// Never try to catch up by more than this many steps at once (after a pause, for example).
const MOST_STEPS: u32 = 4;
/// Blocks that fall off the board are switched off once they are this far down.
const GONE: f32 = -60.0;
/// How long one block takes to fly back to its place, in seconds.
const FLIGHT: f32 = 0.7;
/// The top block of a tower sets off this much later than the bottom one.
const LAST_START: f32 = 0.5;

struct Block {
    body: RigidBodyHandle,
    collider: ColliderHandle,
    size: [f32; 3],
    /// Where the block belongs.
    home: Pose,
    /// Set while the block flies home: where it lay, and the time since it was called back.
    /// The time starts below zero for blocks that have to wait for the ones under them.
    flying: Option<(Pose, f32)>,
}

/// A floor and everything that stands or lies on it.
pub struct Pile {
    world: PhysicsWorld,
    blocks: Vec<Block>,
    /// What the graphics card reads: one matrix per block.
    matrices: Vec<f32>,
    /// Time that has passed but was too short for a whole step.
    leftover: f32,
    /// The state of the random numbers in `roll`.
    dice: u32,
}

impl Pile {
    /// A floor centred on zero, `width` along x and `depth` along z, with its top at y = 0.
    pub fn new(width: f32, depth: f32, seed: u32) -> Pile {
        let mut world = PhysicsWorld::new();
        let thick = 1.0;
        world.insert(
            RigidBodyBuilder::fixed().translation(Vector::new(0.0, -thick, 0.0)),
            ColliderBuilder::cuboid(width / 2.0, thick, depth / 2.0).friction(0.7),
        );
        Pile {
            world,
            blocks: Vec::new(),
            matrices: Vec::new(),
            leftover: 0.0,
            // Multiplying by a large odd number moves neighbouring seeds far apart. The one start that
            // xorshift cannot use is zero.
            dice: seed.wrapping_mul(0x9E37_79B9).max(1),
        }
    }

    /// Adds one block that hangs in place until it is knocked over. Returns its number.
    pub fn add_block(&mut self, centre: [f32; 3], size: [f32; 3]) -> usize {
        let [x, y, z] = centre;
        let [width, height, depth] = size;
        let home = Pose::translation(x, y, z);
        let (body, collider) = self.world.insert(
            // `fixed` means nothing can move it. `knock_over` changes that.
            RigidBodyBuilder::fixed().pose(home),
            ColliderBuilder::cuboid(width / 2.0, height / 2.0, depth / 2.0).friction(0.35),
        );
        self.blocks.push(Block {
            body,
            collider,
            size,
            home,
            flying: None,
        });
        self.matrices.extend([0.0; FLOATS_PER_BLOCK]);
        let number = self.blocks.len() - 1;
        self.write_matrix(number);
        number
    }

    /// Sets `count` blocks free, starting at number `first`, and shoves them along (x, z).
    pub fn knock_over(&mut self, first: usize, count: usize, push: [f32; 2], mood: Mood) {
        self.world.gravity = Vector::new(0.0, -mood.gravity, 0.0);
        let last = (first + count).min(self.blocks.len());
        for number in first..last {
            // Blocks near the top get the full shove and the ones near the floor about half, and
            // each goes its own way a little. So a tower comes apart instead of sliding off whole.
            let height = (number - first + 1) as f32 / count as f32;
            let shove = mood.shove * (0.5 + 0.5 * height);
            let turn = self.roll() * 0.7;
            let (sin, cos) = turn.sin_cos();
            let speed = Vector::new(
                (push[0] * cos - push[1] * sin) * shove,
                self.roll().abs() * 0.2 * mood.shove,
                (push[0] * sin + push[1] * cos) * shove,
            );
            let spin = Vector::new(self.roll(), self.roll(), self.roll()) * mood.spin;
            let block = &mut self.blocks[number];
            block.flying = None;
            if let Some(collider) = self.world.colliders.get_mut(block.collider) {
                collider.set_enabled(true);
                collider.set_restitution(mood.bounce);
            }
            if let Some(body) = self.world.bodies.get_mut(block.body) {
                body.set_enabled(true);
                body.set_body_type(RigidBodyType::Dynamic, true);
                body.set_linvel(speed, true);
                body.set_angvel(spin, true);
            }
        }
    }

    /// Calls `count` blocks back, starting at number `first`. They fly to where they stood, the
    /// lowest ones first, like a tape that runs backwards. On the way they touch nothing.
    pub fn stand_up(&mut self, first: usize, count: usize) {
        let last = (first + count).min(self.blocks.len());
        for number in first..last {
            let block = &mut self.blocks[number];
            let Some(body) = self.world.bodies.get_mut(block.body) else {
                continue;
            };
            // A block that was pushed only a moment ago is still at home, but free to fall. So being at
            // home is not enough: it must be standing fast there as well.
            let stands = body.is_fixed() && *body.position() == block.home;
            if stands || block.flying.is_some() {
                continue;
            }
            body.set_enabled(true);
            body.set_body_type(RigidBodyType::Fixed, true);
            if let Some(collider) = self.world.colliders.get_mut(block.collider) {
                collider.set_enabled(false);
            }
            let wait = LAST_START * (number - first) as f32 / count as f32;
            block.flying = Some((*body.position(), -wait));
        }
    }

    /// Moves the blocks that are flying home. Returns how many are still on their way.
    fn fly_home(&mut self, seconds: f32) -> usize {
        let mut flying = 0;
        for number in 0..self.blocks.len() {
            let block = &mut self.blocks[number];
            let Some((from, passed)) = &mut block.flying else {
                continue;
            };
            *passed += seconds;
            let part = (*passed / FLIGHT).clamp(0.0, 1.0);
            // Starts gently and lands gently.
            let eased = part * part * (3.0 - 2.0 * part);
            let pose = if part < 1.0 {
                flying += 1;
                from.lerp(&block.home, eased)
            } else {
                block.flying = None;
                block.home
            };
            self.world.bodies[block.body].set_position(pose, false);
            if block.flying.is_none() {
                self.world.colliders[block.collider].set_enabled(true);
            }
            self.write_matrix(number);
        }
        flying
    }

    /// Lets `seconds` of time pass. Returns how many blocks are still moving.
    pub fn advance(&mut self, seconds: f32) -> usize {
        self.leftover = (self.leftover + seconds).min(STEP * MOST_STEPS as f32);
        while self.leftover >= STEP {
            self.world.integration_parameters.dt = STEP;
            self.world.step();
            self.leftover -= STEP;
        }
        let mut moving = self.fly_home(seconds);
        for number in 0..self.blocks.len() {
            let handle = self.blocks[number].body;
            let body = &self.world.bodies[handle];
            if !body.is_dynamic() || !body.is_enabled() {
                continue;
            }
            if body.translation().y < GONE {
                self.world.bodies[handle].set_enabled(false);
            } else if !body.is_sleeping() {
                moving += 1;
            }
            self.write_matrix(number);
        }
        moving
    }

    /// 16 numbers per block, block after block, ready for the graphics card.
    pub fn matrices(&self) -> &[f32] {
        &self.matrices
    }

    /// Lowest and highest point of any block's centre. Handy for tests and for the example.
    pub fn heights(&self) -> (f32, f32) {
        self.blocks
            .iter()
            .map(|block| self.world.bodies[block.body].translation().y)
            .fold((f32::MAX, f32::MIN), |(low, high), y| {
                (low.min(y), high.max(y))
            })
    }

    fn write_matrix(&mut self, number: usize) {
        let block = &self.blocks[number];
        let mut matrix = self.world.bodies[block.body]
            .position()
            .to_mat4()
            .to_cols_array();
        // The first three columns say which way the block points. Making each one as long as the
        // block is wide, tall and deep stretches a 1 x 1 x 1 cube into the right shape.
        for (axis, size) in block.size.iter().enumerate() {
            for row in 0..3 {
                matrix[axis * 4 + row] *= size;
            }
        }
        let start = number * FLOATS_PER_BLOCK;
        self.matrices[start..start + FLOATS_PER_BLOCK].copy_from_slice(&matrix);
    }

    /// A repeatable random number between -1 and 1 (xorshift). Same seed, same tumble.
    fn roll(&mut self) -> f32 {
        self.dice ^= self.dice << 13;
        self.dice ^= self.dice >> 17;
        self.dice ^= self.dice << 5;
        self.dice as f32 / u32::MAX as f32 * 2.0 - 1.0
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tower(seed: u32) -> Pile {
        let mut pile = Pile::new(40.0, 40.0, seed);
        for i in 0..20 {
            pile.add_block([0.0, 0.15 + i as f32 * 0.3, 0.0], [0.9, 0.28, 0.9]);
        }
        pile
    }

    #[test]
    fn a_tower_stands_still_until_it_is_knocked_over() {
        let mut pile = tower(1);
        let before = pile.matrices().to_vec();
        for _ in 0..120 {
            assert_eq!(pile.advance(STEP), 0);
        }
        assert_eq!(pile.matrices(), before);
    }

    #[test]
    fn a_calm_fall_comes_to_rest_on_the_floor() {
        let mut pile = tower(2);
        pile.knock_over(0, 20, [1.0, 0.0], Mood::at(2.0));
        let mut moving = 20;
        for _ in 0..60 * 12 {
            moving = pile.advance(STEP);
        }
        assert_eq!(
            moving, 0,
            "everything should be asleep after twelve seconds"
        );
        let (low, high) = pile.heights();
        assert!(
            low > 0.05,
            "nothing may sink through the floor (lowest centre {low})"
        );
        assert!(
            high < 2.0,
            "the tower should no longer be standing (highest centre {high})"
        );
    }

    #[test]
    fn the_same_seed_gives_the_same_tumble() {
        let run = |seed| {
            let mut pile = tower(seed);
            pile.knock_over(0, 20, [0.0, 1.0], Mood::at(11.0));
            for _ in 0..200 {
                pile.advance(STEP);
            }
            pile.matrices().to_vec()
        };
        assert_eq!(run(9), run(9));
        assert_ne!(run(9), run(10));
    }

    #[test]
    fn a_tower_that_is_called_back_stands_exactly_as_before() {
        for dial in [1.0, 6.0, 11.0] {
            let mut pile = tower(4);
            let before = pile.matrices().to_vec();
            pile.knock_over(0, 20, [0.3, 1.0], Mood::at(dial));
            for _ in 0..90 {
                pile.advance(STEP);
            }
            assert_ne!(pile.matrices(), before);
            pile.stand_up(0, 20);
            let mut moving = 20;
            for _ in 0..90 {
                moving = pile.advance(STEP);
            }
            assert_eq!(moving, 0, "a second and a half should be enough");
            assert_eq!(pile.matrices(), before);
            // And it can fall again.
            pile.knock_over(0, 20, [0.3, 1.0], Mood::at(dial));
            pile.advance(STEP);
            assert_ne!(pile.matrices(), before);
        }
    }

    #[test]
    fn a_tower_called_back_in_the_moment_of_the_push_never_falls() {
        let mut pile = tower(6);
        let before = pile.matrices().to_vec();
        pile.knock_over(0, 20, [1.0, 0.0], Mood::at(5.0));
        pile.stand_up(0, 20);
        for _ in 0..180 {
            pile.advance(STEP);
        }
        assert_eq!(pile.matrices(), before);
    }

    #[test]
    fn neighbouring_seeds_fall_differently() {
        let first_rolls: Vec<f32> = (0..100).map(|seed| tower(seed).roll()).collect();
        for (i, roll) in first_rolls.iter().enumerate() {
            assert!(!first_rolls[..i].contains(roll), "seed {i} is not new");
        }
    }

    #[test]
    fn calling_back_a_standing_tower_changes_nothing() {
        let mut pile = tower(5);
        let before = pile.matrices().to_vec();
        pile.stand_up(0, 20);
        assert_eq!(pile.advance(STEP), 0);
        assert_eq!(pile.matrices(), before);
    }

    #[test]
    fn even_a_full_goat_never_breaks_the_numbers() {
        let mut pile = tower(3);
        pile.knock_over(0, 20, [0.7, 0.7], Mood::at(11.0));
        for _ in 0..60 * 20 {
            pile.advance(STEP);
            assert!(pile.matrices().iter().all(|number| number.is_finite()));
        }
    }
}
