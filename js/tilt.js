/* ==========================================================================
   3D TILT FOR FRAMED PHOTOS (.photo-frame)
   Tilts each frame toward the cursor and moves its shadow and glare.
   Only runs on devices with a real mouse, and not when the visitor
   asks for reduced motion. Styles live in css/base.css.
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
  const canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!canHover || reduceMotion) return;

  const MAX_TILT = 7; // degrees
  const MAX_SHADOW_SHIFT = 18; // px

  document.querySelectorAll('.photo-frame:not(.tour-frame)').forEach((frame) => {
    let frameRequest = null;

    function reset() {
      frame.classList.remove('is-tilting');
      frame.style.setProperty('--rx', '0deg');
      frame.style.setProperty('--ry', '0deg');
      frame.style.setProperty('--sx', '0px');
      frame.style.setProperty('--sy', '0px');
    }

    frame.addEventListener('mousemove', (e) => {
      if (frameRequest) return;
      frameRequest = requestAnimationFrame(() => {
        frameRequest = null;
        const rect = frame.getBoundingClientRect();
        // -0.5 .. 0.5 from the centre of the frame
        const px = (e.clientX - rect.left) / rect.width - 0.5;
        const py = (e.clientY - rect.top) / rect.height - 0.5;

        frame.classList.add('is-tilting');
        frame.style.setProperty('--ry', `${(px * MAX_TILT * 2).toFixed(2)}deg`);
        frame.style.setProperty('--rx', `${(-py * MAX_TILT * 2).toFixed(2)}deg`);
        // Shadow falls away from the raised side
        frame.style.setProperty('--sx', `${(-px * MAX_SHADOW_SHIFT * 2).toFixed(1)}px`);
        frame.style.setProperty('--sy', `${(-py * MAX_SHADOW_SHIFT).toFixed(1)}px`);
        frame.style.setProperty('--gx', `${((px + 0.5) * 100).toFixed(1)}%`);
        frame.style.setProperty('--gy', `${((py + 0.5) * 100).toFixed(1)}%`);
      });
    });

    frame.addEventListener('mouseleave', () => {
      if (frameRequest) {
        cancelAnimationFrame(frameRequest);
        frameRequest = null;
      }
      reset();
    });
  });
});
