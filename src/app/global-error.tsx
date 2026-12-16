"use client";

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en">
      <body
        style={{
          fontFamily: "ui-sans-serif, system-ui, sans-serif",
          margin: 0,
          display: "grid",
          placeItems: "center",
          minHeight: "100vh",
          background: "#fbfaf7",
          color: "#16181c",
          padding: "1.25rem",
        }}
      >
        <div style={{ maxWidth: "26rem" }}>
          <h1 style={{ fontSize: "1.5rem", margin: "0 0 0.5rem" }}>
            Something went wrong
          </h1>
          <p style={{ color: "#52575f", lineHeight: 1.6, margin: "0 0 1.25rem" }}>
            Your interviews and recordings are saved. Reload the page to try again.
          </p>
          <button
            type="button"
            onClick={reset}
            style={{
              background: "#1f4ed8",
              color: "#fff",
              border: 0,
              borderRadius: 10,
              padding: "0.625rem 1.125rem",
              fontSize: "0.9375rem",
              cursor: "pointer",
            }}
          >
            Reload
          </button>
        </div>
      </body>
    </html>
  );
}
