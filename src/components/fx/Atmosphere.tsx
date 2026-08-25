"use client";

import { useEffect, useState } from "react";

export function Atmosphere() {
  const [pos, setPos] = useState({ x: 50, y: 22 });

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      setPos({
        x: (e.clientX / window.innerWidth) * 100,
        y: (e.clientY / window.innerHeight) * 100,
      });
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, []);

  return (
    <>
      <div
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background: `radial-gradient(640px circle at ${pos.x}% ${pos.y}%, rgba(11,99,246,0.08), transparent 46%)`,
        }}
      />
      <div className="grain" />
    </>
  );
}
