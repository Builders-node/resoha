/**
 * Єдиний лоадер сайту — сірі «цеглинки» з пульсом (.sk). Ніяких спінерів і голого «Loading…»:
 * сторінки (loading.tsx), кабінети, адмінка й панелі збирають каркас із цих шматків,
 * тож поки йдуть дані, видно форму того, що зʼявиться, а висота не стрибає.
 */
export function Sk({ className = '', style }: { className?: string; style?: React.CSSProperties }) {
  return <span className={`sk ${className}`.trim()} style={style} aria-hidden="true" />;
}

/** Коротка смужка в рядку тексту — замість «Loading…» у лічильнику чи кнопці. */
export function SkInline({ width }: { width?: number }) {
  return <span className="sk sk--inline" style={width ? { width } : undefined} role="status" aria-label="Loading" />;
}

/** Сітка карток тієї ж форми, що й реальні: висота не стрибне після завантаження. */
export function SkCards({ n = 4, tall = false, cols = 4 }: { n?: number; tall?: boolean; cols?: 3 | 4 }) {
  return (
    <div className={`grid grid--${cols}`} aria-busy="true">
      {Array.from({ length: n }, (_, i) => (
        <Sk key={i} className={`sk--card ${tall ? 'sk--tall' : ''}`} style={{ animationDelay: `${i * 60}ms` }} />
      ))}
    </div>
  );
}

export function SkSectionHead() {
  return (
    <div className="sk-head">
      <Sk className="sk--title" />
      <Sk className="sk--line" style={{ maxWidth: 240 }} />
    </div>
  );
}

/** Рядки списку чи таблиці: (необовʼязковий) заголовок і кілька смуг. */
export function SkRows({ n = 4, title = true }: { n?: number; title?: boolean }) {
  return (
    <div className="sk-stack" role="status" aria-busy="true" aria-label="Loading">
      {title && <Sk className="sk--title" style={{ maxWidth: 220, marginBottom: 6 }} />}
      {Array.from({ length: n }, (_, i) => (
        <Sk key={i} className="sk--row" style={{ animationDelay: `${i * 60}ms` }} />
      ))}
    </div>
  );
}

/** Панель кабінету, поки вантажиться: та сама рамка, що й у справжньої. */
export function SkPanel({ n = 4, title = true }: { n?: number; title?: boolean }) {
  return <div className="panel"><SkRows n={n} title={title} /></div>;
}

/**
 * Каркас кабінету (ріелтор, забудовник, адмін, покупець): меню ліворуч, шапка профілю,
 * цифри й панель — сторінка не стрибає, коли приходять справжні дані.
 */
export function SkDashboard({ stats = true, nav = 7, admin = false }: { stats?: boolean; nav?: number; admin?: boolean }) {
  return (
    <div className={`wrap dash ${admin ? 'dash--admin' : ''}`} role="status" aria-busy="true" aria-label="Loading">
      <div className="sidenav sk-nav">
        {Array.from({ length: nav }, (_, i) => (
          <Sk key={i} className="sk--nav" style={{ animationDelay: `${i * 40}ms` }} />
        ))}
      </div>
      <div>
        <div className="profile-head">
          <Sk className="sk--avatar" style={{ width: 72, height: 72 }} />
          <div className="sk-stack" style={{ flex: 1 }}>
            <Sk className="sk--title" style={{ maxWidth: 220 }} />
            <Sk className="sk--line" style={{ maxWidth: 160 }} />
          </div>
        </div>
        {stats && (
          <div className="stats">
            {Array.from({ length: 4 }, (_, i) => (
              <Sk key={i} className="sk--stat" style={{ animationDelay: `${i * 60}ms` }} />
            ))}
          </div>
        )}
        <SkPanel n={5} />
      </div>
    </div>
  );
}

/** Аналітика: ряд плиток-цифр, великий графік і дві панелі — як у готовому звіті. */
export function AnalyticsSkeleton() {
  return (
    <div className="sk-stack" role="status" aria-busy="true" aria-label="Loading" style={{ gap: 20, marginTop: 20 }}>
      <div className="an-kpis">
        {Array.from({ length: 6 }, (_, i) => (
          <Sk key={i} className="sk--stat" style={{ minHeight: 96, animationDelay: `${i * 60}ms` }} />
        ))}
      </div>
      <Sk className="sk--panel" style={{ minHeight: 260 }} />
      <div className="an-grid2">
        <Sk className="sk--panel" />
        <Sk className="sk--panel" />
      </div>
    </div>
  );
}
