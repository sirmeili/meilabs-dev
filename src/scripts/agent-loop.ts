// Agent loop orbit (R = 92 around 140,140).
export function startAgentLoop(): void {
  const orbitDot = document.getElementById('orbitDot');
  const orbitGlow = document.getElementById('orbitGlow');
  const orbitTrail = document.getElementById('orbitTrail');
  if (!orbitDot || !orbitGlow || !orbitTrail) return;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const nodes = {
    plan: [document.getElementById('wash-plan'), document.getElementById('label-plan')],
    act: [document.getElementById('wash-act'), document.getElementById('label-act')],
    observe: [document.getElementById('wash-observe'), document.getElementById('label-observe')],
  };

  const CX = 140, CY = 140, R = 92, PERIOD_MS = 9600;

  function polar(angleDeg: number) {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return { x: CX + R * Math.cos(rad), y: CY + R * Math.sin(rad) };
  }

  function arc(startAngle: number, endAngle: number) {
    const s = polar(startAngle), e = polar(endAngle);
    const sweep = ((endAngle - startAngle) + 360) % 360;
    return `M ${s.x.toFixed(2)} ${s.y.toFixed(2)} A ${R} ${R} 0 ${sweep > 180 ? 1 : 0} 1 ${e.x.toFixed(2)} ${e.y.toFixed(2)}`;
  }

  function drawAt(angle: number) {
    const p = polar(angle);
    orbitDot!.setAttribute('cx', p.x.toFixed(2));
    orbitDot!.setAttribute('cy', p.y.toFixed(2));
    orbitGlow!.setAttribute('cx', p.x.toFixed(2));
    orbitGlow!.setAttribute('cy', p.y.toFixed(2));
    orbitTrail!.setAttribute('d', arc(angle - 44, angle));
    const active = angle >= 330 || angle < 60 ? 'plan' : angle < 180 ? 'act' : 'observe';
    for (const [name, els] of Object.entries(nodes)) {
      els.forEach((el) => el?.classList.toggle('active', name === active));
    }
  }

  let rafId: number | null = null;
  let startTime: number | null = null;
  function tick(ts: number) {
    if (startTime === null) startTime = ts;
    drawAt((((ts - startTime) % PERIOD_MS) / PERIOD_MS) * 360);
    rafId = requestAnimationFrame(tick);
  }

  function setMotion() {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = null;
    startTime = null;
    if (reduceMotion.matches) drawAt(20); // still frame: dot just past "plan"
    else rafId = requestAnimationFrame(tick);
  }

  reduceMotion.addEventListener('change', setMotion);
  setMotion();
}
