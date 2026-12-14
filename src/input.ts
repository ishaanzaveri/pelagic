export const touch =
  navigator.maxTouchPoints > 0 || matchMedia("(pointer: coarse)").matches;
export const keys = new Set<string>();
export const held = (...names: string[]) => names.some((key) => keys.has(key));

// Keep touch separate so releasing a finger never cancels a held keyboard key.
export const pad = {
  steer: 0,
  swim: false,
  brake: false,
  rise: false,
  descend: false,
  power: false,
};

// A second thumb doesn't generate a click while the first holds the stick.
export function action(id: string, run: () => void) {
  const button = document.getElementById(id)!;
  button.onclick = run;
  button.onpointerdown = (e) => {
    if (e.pointerType === "touch" && !e.isPrimary) {
      e.preventDefault();
      run();
    }
  };
}

export function bindInput(
  canvas: HTMLCanvasElement,
  active: () => boolean,
  look: (dx: number, dy: number) => void,
  zoom: (delta: number) => void
) {
  const el = (id: string) => document.getElementById(id)!;
  const fingers = new Map<number, { x: number; y: number }>();
  function span() {
    const [a, b] = fingers.values();
    return Math.hypot(a.x - b.x, a.y - b.y);
  }
  canvas.onpointerdown = (e) => {
    if (!active() || fingers.size >= 2) return;
    canvas.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  canvas.onpointermove = (e) => {
    const point = fingers.get(e.pointerId);
    if (!point) return;
    const pinching = fingers.size === 2;
    const before = pinching ? span() : 0;
    const dx = e.clientX - point.x,
      dy = e.clientY - point.y;
    point.x = e.clientX;
    point.y = e.clientY;
    if (pinching) zoom((before - span()) * 0.015);
    else {
      const scale = e.pointerType === "touch" ? 0.008 : 0.004;
      look(dx * scale, -dy * scale);
    }
  };
  canvas.onpointerup =
    canvas.onpointercancel =
    canvas.onlostpointercapture =
      (e) => fingers.delete(e.pointerId);
  canvas.onwheel = (e) => {
    if (active()) zoom(e.deltaY * 0.004);
  };

  const releases: (() => void)[] = [];
  // Each control owns one contact, even when a thumb slides outside its bounds.
  function hold(id: string, move: (e: PointerEvent) => void, stop: () => void) {
    const target = el(id);
    let owner: number | null = null;
    function release() {
      owner = null;
      target.classList.remove("held");
      stop();
    }
    releases.push(release);
    target.onpointerdown = (e) => {
      if (!active() || owner !== null) return;
      owner = e.pointerId;
      target.setPointerCapture(owner);
      target.classList.add("held");
      move(e);
    };
    target.onpointermove = (e) => {
      if (owner === e.pointerId) move(e);
    };
    target.onpointerup =
      target.onpointercancel =
      target.onlostpointercapture =
        (e) => {
          if (owner === e.pointerId) release();
        };
  }

  const thumb = el("thumb");
  hold(
    "stick",
    (e) => {
      const rect = el("stick").getBoundingClientRect();
      const radius = rect.width * 0.32;
      const dx = e.clientX - rect.left - rect.width / 2;
      const dy = e.clientY - rect.top - rect.height / 2;
      const scale = Math.max(radius, Math.hypot(dx, dy));
      const x = dx / scale,
        y = dy / scale;
      thumb.style.transform = `translate(${radius * x}px, ${radius * y}px)`;
      pad.steer = (Math.sign(x) * Math.max(0, Math.abs(x) - 0.2)) / 0.8;
      pad.swim = y < -0.24;
      pad.brake = y > 0.24;
    },
    () => {
      thumb.style.transform = "";
      pad.steer = 0;
      pad.swim = pad.brake = false;
    }
  );
  for (const id of ["rise", "descend"] as const)
    hold(
      id,
      () => (pad[id] = true),
      () => (pad[id] = false)
    );

  function power(on: boolean) {
    pad.power = on;
    el("power").setAttribute("aria-pressed", String(on));
  }
  action("power", () => power(!pad.power));

  function clear() {
    keys.clear();
    fingers.clear();
    for (const release of releases) release();
    power(false);
  }
  window.addEventListener("blur", clear);
  window.addEventListener("orientationchange", clear);
  return clear;
}
