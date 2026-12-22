//! Deterministic flight computations. The host owns the match, the clocks and
//! the pilots. A single, private binary64 scratchpad crosses the ABI per call.
mod body;
mod flight;
mod math;
#[cfg(not(target_arch = "wasm32"))]
mod node;
mod pillars;
mod terrain;
mod weather;

const WORDS: usize = 1024;
type Pad = [f64; WORDS];

fn dispatch(p: &mut Pad) {
    match p[0] as u32 {
        0 => {
            let (x, y) = (p[1], p[2]);
            p[3] = math::sin(x);
            p[4] = math::cos(x);
            p[5] = math::atan2(x, y);
            p[7] = math::exp(x);
            p[8] = math::hypot(x, y);
        }
        1 => flight::half_step(p, false),
        2 => flight::half_step(p, true),
        3..=6 | 9 => terrain::dispatch(p),
        7..=8 => weather::dispatch(p),
        _ => p[0] = -1.0,
    }
}

#[cfg(target_arch = "wasm32")]
mod web {
    use super::*;

    static mut PAD: Pad = [0.0; WORDS];

    #[no_mangle]
    pub extern "C" fn buffer() -> *mut Pad {
        &raw mut PAD
    }

    #[no_mangle]
    pub extern "C" fn run() {
        // Each worker has its own non-shared Wasm instance. No callbacks to
        // application code during a call, only the host's built-in Math.
        unsafe { dispatch(&mut *buffer()) }
    }
}
