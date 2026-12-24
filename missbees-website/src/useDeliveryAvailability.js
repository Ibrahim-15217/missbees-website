import { useEffect, useState } from "react";
import { orderApi } from "./order-api";

export default function useDeliveryAvailability() {
  const [config, setConfig] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    orderApi("delivery", { signal: controller.signal })
      .then(setConfig)
      .catch(() => {
        if (!controller.signal.aborted) setConfig({ enabled: false });
      });
    return () => controller.abort();
  }, []);

  return [config, setConfig];
}
