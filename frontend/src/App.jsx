import { useState } from "react";
import { checkBackendHealth } from "./services/api.js";

const WORKFLOW_STEPS = [
  {
    step: "01",
    name: "Find",
    description: "Identify relevant candidate webpages for a query."
  },
  {
    step: "02",
    name: "Inspect",
    description: "Examine webpage structure and locate relevant content slices without returning full page text."
  },
  {
    step: "03",
    name: "Open",
    description: "Retrieve only the selected content slice with verifiable source context."
  }
];

export default function App() {
  const [status, setStatus] = useState("idle");
  const [statusMessage, setStatusMessage] = useState("Not checked yet.");

  async function handleCheckConnection() {
    setStatus("loading");
    setStatusMessage("Checking backend connection...");

    try {
      const data = await checkBackendHealth();
      setStatus("success");
      setStatusMessage(data?.message || "SmartSlice API is running");
    } catch (error) {
      setStatus("error");
      if (error.response) {
        setStatusMessage(
          `Backend responded with status ${error.response.status}: ${error.response.data?.message || "Unexpected response"}`
        );
      } else if (error.request) {
        setStatusMessage("Unable to reach the backend at /api/health. Ensure the Express server is running on port 5000.");
      } else {
        setStatusMessage(error.message || "Failed to check backend connection.");
      }
    }
  }

  return (
    <main className="page">
      <section className="card">
        <p className="eyebrow">Phase 1 Foundation</p>
        <h1 className="title">SmartSlice</h1>
        <p className="tagline">Extract what matters.</p>
        <p className="summary">
          SmartSlice helps AI agents retrieve only relevant, verifiable webpage sections instead of
          consuming entire pages.
        </p>

        <div className="workflow" aria-label="Find-Inspect-Open workflow">
          {WORKFLOW_STEPS.map((item) => (
            <div className="workflow-step" key={item.step}>
              <span className="step-badge">{item.step}</span>
              <div>
                <h2>{item.name}</h2>
                <p>{item.description}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="status-panel">
          <div className="status-header">
            <span className="status-label">Backend connection status</span>
            <span className={`status-pill status-${status}`}>
              {status === "idle" && "Idle"}
              {status === "loading" && "Checking..."}
              {status === "success" && "Connected"}
              {status === "error" && "Unavailable"}
            </span>
          </div>
          <p className="status-message" role="status">
            {statusMessage}
          </p>
          <button
            type="button"
            className="check-button"
            onClick={handleCheckConnection}
            disabled={status === "loading"}
          >
            {status === "loading" ? "Checking..." : "Check Backend Connection"}
          </button>
        </div>
      </section>
    </main>
  );
}
