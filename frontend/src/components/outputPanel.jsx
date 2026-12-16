export default function OutputPanel({ result, expected, running }) {
  return (
    <section className="ti-output" aria-live="polite">
      <h2>
        Output{" "}
        {result?.success && (
          <span className={result.matched ? "positive" : "negative"}>
            {result.matched ? "Example output matched" : "Output differs"}
          </span>
        )}
      </h2>
      {running ? (
        <p>Running examples…</p>
      ) : !result ? (
        <p>Run your solution to compare the output with the examples.</p>
      ) : (
        <>
          {result.error && <pre className="negative">{result.error}</pre>}
          {(result.output || result.success) && <pre>{result.output || "No output"}</pre>}
          {result.success && !result.matched && (
            <>
              <p>Expected</p>
              <pre>{expected}</pre>
            </>
          )}
        </>
      )}
    </section>
  );
}
