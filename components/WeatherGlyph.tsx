/** The eight weather looks the app draws. */
export type Sky = "clear" | "partly" | "cloudy" | "fog" | "rain" | "snow" | "ice" | "storm";

/** WMO weather code → what to draw and what to call it. */
export function describeWeather(code: number): { sky: Sky; label: string } {
  if (code === 0) return { sky: "clear", label: "Clear" };
  if (code === 1) return { sky: "partly", label: "Mostly clear" };
  if (code === 2) return { sky: "partly", label: "Partly cloudy" };
  if (code === 45 || code === 48) return { sky: "fog", label: "Foggy" };
  if (code >= 51 && code <= 55) return { sky: "rain", label: "Drizzle" };
  if (code === 56 || code === 57 || code === 66 || code === 67) return { sky: "ice", label: "Freezing rain" };
  if (code === 61) return { sky: "rain", label: "Light rain" };
  if (code === 65) return { sky: "rain", label: "Heavy rain" };
  if (code === 63) return { sky: "rain", label: "Rain" };
  if (code === 71) return { sky: "snow", label: "Light snow" };
  if (code === 75) return { sky: "snow", label: "Heavy snow" };
  if (code === 73 || code === 77) return { sky: "snow", label: "Snow" };
  if (code >= 80 && code <= 82) return { sky: "rain", label: "Showers" };
  if (code === 85 || code === 86) return { sky: "snow", label: "Snow showers" };
  if (code >= 95) return { sky: "storm", label: "Thunderstorms" };
  return { sky: "cloudy", label: "Cloudy" };
}

const MOON = "M20.5 5.500a11 11 0 1 0 8 17.500A10 10 0 0 1 20.5 5.500z";

function Cloud({ y = 0 }: { y?: number }) {
  return (
    <g transform={`translate(0 ${y})`}>
      <path className="fill-sky-shade" d="M12 30a7 7 0 0 1-.6-14 9.5 9.5 0 0 1 18.2-1.800A8 8 0 0 1 30 30z" />
      <path className="fill-white" d="M12 28a6 6 0 0 1-.3-12 9.5 9.5 0 0 1 17.9-1.800A7 7 0 0 1 30 28z" />
    </g>
  );
}

/** A small filled weather picture for use on the weather card's dark sky.
 *  Decorative: always pair it with words. */
export function WeatherGlyph({ sky, night = false, size = 28 }: { sky: Sky; night?: boolean; size?: number }) {
  const drop = "stroke-sky-drop";
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden className="shrink-0">
      {sky === "clear" &&
        (night ? (
          <path className="fill-sky-moon" d={MOON} transform="translate(2 4)" />
        ) : (
          <g className="stroke-sky-sun" strokeWidth={3} strokeLinecap="round">
            <circle cx={20} cy={20} r={8.5} className="fill-sky-sun" stroke="none" />
            {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
              <path key={a} d="M20 7V4" transform={`rotate(${a} 20 20)`} />
            ))}
          </g>
        ))}
      {sky === "partly" && (
        <>
          {night ? (
            <path className="fill-sky-moon" d={MOON} transform="translate(11 -1) scale(.8)" />
          ) : (
            <circle cx={27} cy={13} r={8.5} className="fill-sky-sun" />
          )}
          <Cloud y={5} />
        </>
      )}
      {sky === "cloudy" && <Cloud y={2} />}
      {sky === "fog" && (
        <>
          <Cloud y={-4} />
          <path className="stroke-sky-shade" strokeWidth={2.6} strokeLinecap="round" d="M8 31h24M12 36h16" />
        </>
      )}
      {(sky === "rain" || sky === "ice" || sky === "storm") && <Cloud y={-5} />}
      {sky === "rain" && <path className={drop} strokeWidth={2.6} strokeLinecap="round" d="m14 29-2 6M21.5 29l-2 6M29 29l-2 6" />}
      {sky === "storm" && (
        <>
          <path className={drop} strokeWidth={2.6} strokeLinecap="round" d="m12 29-2 6M31 29l-2 6" />
          <path className="fill-sky-sun" d="m22 24-6 8h4l-2 7 7-9h-4l3-6z" />
        </>
      )}
      {sky === "ice" && (
        <>
          <path className={drop} strokeWidth={2.6} strokeLinecap="round" d="m14 29-2 6M29 29l-2 6" />
          <circle cx={21} cy={33} r={1.9} className="fill-white" />
        </>
      )}
      {sky === "snow" && (
        <>
          <Cloud y={-5} />
          <g className="fill-white">
            <circle cx={12} cy={30} r={2} />
            <circle cx={20.5} cy={33} r={2} />
            <circle cx={29} cy={30} r={2} />
            <circle cx={14.5} cy={37} r={1.7} />
            <circle cx={26.5} cy={37} r={1.7} />
          </g>
        </>
      )}
    </svg>
  );
}
