/**
 * Електронна візитка агента (/c/<id>): окрема сторінка без рейки, меню й підвалу сайту —
 * її відкривають з QR на телефоні, і вона має виглядати як візитка, а не як сторінка каталогу.
 */
export default function CardLayout({ children }: { children: React.ReactNode }) {
  return <main className="vc-page">{children}</main>;
}
