import { LOGO_PATHS, LOGO_RATIO, LOGO_TONES, LOGO_VIEWBOX, type LogoTone } from '@/lib/logo';

/**
 * Знак Hogarli: ізометричний будинок. Той самий контур лежить в app/icon.svg як фавікон;
 * тут — інлайном, без зайвого запиту. size — висота знака; tone — набір відтінків граней:
 * orange на світлому тлі, light на темному (сайдбар, темні підвали й картки).
 * hat — святкова шапка Санти на даху (зимові свята, lib/season.ts): 'ink' — темна на світлому тлі,
 * 'light' — світла на темній рейці. Шапка виходить за межі знака вгору (overflow:visible).
 */
export default function Logo({ size = 40, tone = 'orange', className = '', hat }: {
  size?: number; tone?: LogoTone; className?: string; hat?: 'ink' | 'light';
}) {
  const fills = LOGO_TONES[tone];
  const [body, trim] = hat === 'light' ? ['#FFFFFF', '#DEDEDE'] : ['#0F0F10', '#D5D5D1'];
  return (
    <svg
      className={`logo-mark${hat ? ' logo-mark--hat' : ''} ${className}`.trim()}
      width={Math.round(size * LOGO_RATIO)} height={size} viewBox={LOGO_VIEWBOX}
      fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"
    >
      {LOGO_PATHS.map((d, i) => <path key={i} fill={fills[i]} d={d} />)}
      {hat && (
        <g transform="translate(300,-8) rotate(-14)">
          <path fill={body} d="M-70 10C-60-70 10-120 70-105C95-98 110-70 118-40L95-45C85-70 60-80 40-70C10-55 30 0 70 10Z" />
          <rect fill={trim} x="-92" y="-2" width="184" height="44" rx="22" />
          <circle fill={trim} cx="112" cy="-36" r="24" />
        </g>
      )}
    </svg>
  );
}
