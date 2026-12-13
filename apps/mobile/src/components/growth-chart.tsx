import { useAppTheme } from '@/lib/theme';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';

const WIDTH = 320;
const HEIGHT = 120;
const PAD = 8;

/**
 * The return builds up in a straight line. What is earned is filled in, the rest is dashed, and
 * the dot is today. Decoration only: the amounts around it say the same in words.
 */
export function GrowthChart({ day, days }: { day: number; days: number }) {
  const { colors, extra } = useAppTheme();
  const share = days > 0 ? day / days : 0;
  const x = (part: number) => PAD + part * (WIDTH - 2 * PAD);
  const y = (part: number) => HEIGHT - PAD - part * (HEIGHT - 2 * PAD);
  const nowX = x(share);
  const nowY = y(share);
  return (
    <Svg
      width="100%"
      height={HEIGHT}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      preserveAspectRatio="none"
      aria-hidden
    >
      <Defs>
        <LinearGradient id="earned" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={extra.accent} stopOpacity={0.32} />
          <Stop offset="1" stopColor={extra.accent} stopOpacity={0.02} />
        </LinearGradient>
      </Defs>
      <Line x1={x(0)} y1={y(0)} x2={x(1)} y2={y(0)} stroke={colors.border} strokeWidth={1} />
      <Path d={`M${x(0)} ${y(0)}L${nowX} ${nowY}L${nowX} ${y(0)}Z`} fill="url(#earned)" />
      <Line
        x1={nowX}
        y1={nowY}
        x2={x(1)}
        y2={y(1)}
        stroke={extra.muted}
        strokeWidth={2}
        strokeDasharray="4 6"
        strokeLinecap="round"
      />
      <Line
        x1={x(0)}
        y1={y(0)}
        x2={nowX}
        y2={nowY}
        stroke={extra.accent}
        strokeWidth={3}
        strokeLinecap="round"
      />
      <Circle cx={nowX} cy={nowY} r={9} fill={extra.accent} fillOpacity={0.2} />
      <Circle cx={nowX} cy={nowY} r={5} fill={extra.accent} stroke={colors.card} strokeWidth={2} />
    </Svg>
  );
}
