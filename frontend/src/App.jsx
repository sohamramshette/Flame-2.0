import { useEffect, useState } from "react";
import { checkBackendHealth } from "./services/api.js";
import Header from "./components/Header.jsx";
import Home from "./pages/Home.jsx";

export default function App() {
  const [healthStatus, setHealthStatus] = useState("idle");
  const [healthMessage, setHealthMessage] = useState("Not checked yet.");

  async function handleCheckHealth() {
    setHealthStatus("loading");
    setHealthMessage("Checking backend connection…");

    try {
      const data = await checkBackendHealth();
      setHealthStatus("success");
      setHealthMessage(data?.message || "SmartSlice API is running");
    } catch (error) {
      setHealthStatus("error");
      setHealthMessage(error?.message || "Unable to reach backend on port 8787.");
    }
  }

  useEffect(() => {
    handleCheckHealth();
  }, []);

  return (
    <div className="app-root">
      <Header
        healthStatus={healthStatus}
        healthMessage={healthMessage}
        onCheckHealth={handleCheckHealth}
      />
      <Home />
    </div>
  );
}
