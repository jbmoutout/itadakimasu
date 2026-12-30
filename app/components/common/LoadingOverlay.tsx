import { useEffect, useState } from "react";
import Image from "next/image";

const SHOW_AFTER_MS = 300;

/** Appears only when loading is slow enough to notice, so fast loads don't flash it. */
export const LoadingOverlay = () => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), SHOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);

  if (!visible) return null;

  return (
    <div className="mt-4">
      <Image
        src="/images/loading.gif"
        alt="Loading..."
        width={500}
        height={0}
        style={{ width: "500px", height: "auto" }}
      />
    </div>
  );
};
