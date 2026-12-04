import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRoot } from "react-dom/client";
import { FinsdkProvider } from "@meta-platform/ui";
import "@meta-platform/ui/styles.css";
import "./glass/glass.css";
import "./dashboard.css";
import { Toaster } from "sonner";
import { App } from "./App";
import { isPreviewMock } from "./preview/env";
import { PreviewBootstrap } from "./preview/PreviewBootstrap";

// Giao diện kính cố định nền sáng: không áp cài đặt hiển thị (nền/màu nhấn) của app platform cũ.

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 30_000 },
  },
});

const tree = (
  <>
    <App />
    <Toaster richColors closeButton position="top-right" />
  </>
);

createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={queryClient}>
    {isPreviewMock() ? (
      <PreviewBootstrap>{tree}</PreviewBootstrap>
    ) : (
      <FinsdkProvider basePath="/platform-v2">{tree}</FinsdkProvider>
    )}
  </QueryClientProvider>,
);
