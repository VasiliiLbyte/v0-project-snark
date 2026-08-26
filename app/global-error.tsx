"use client"

/**
 * A-7: global-error.tsx — ловит ошибки корневого layout (AuthProvider и пр.),
 * когда app/error.tsx уже не может отрендериться. Должен содержать <html>/<body>.
 * Инлайн-стили — намеренно: при ошибке root-layout нельзя полагаться на CSS-импорты.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <html lang="ru">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#eef2f5",
          fontFamily: "system-ui, -apple-system, sans-serif",
        }}
      >
        <div
          style={{
            maxWidth: 420,
            margin: 24,
            padding: "36px 32px",
            background: "#ffffff",
            border: "1px solid #dde3ee",
            borderRadius: 12,
            textAlign: "center",
          }}
        >
          <p
            style={{
              margin: "0 0 10px",
              fontSize: 12,
              fontWeight: 700,
              letterSpacing: 2,
              color: "#dd6744",
            }}
          >
            СНАРК · ПОРТАЛ
          </p>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: "#16223b" }}>
            Критическая ошибка
          </h1>
          <p
            style={{
              margin: "12px 0 0",
              fontSize: 14,
              lineHeight: 1.55,
              color: "#727c91",
            }}
          >
            Произошла непредвиденная ошибка. Обновите страницу или попробуйте ещё раз чуть позже.
          </p>
          <button
            type="button"
            onClick={reset}
            style={{
              marginTop: 22,
              padding: "10px 20px",
              borderRadius: 8,
              border: "1px solid #16223b",
              background: "#16223b",
              color: "#ffffff",
              fontSize: 14,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Повторить
          </button>
        </div>
      </body>
    </html>
  )
}
