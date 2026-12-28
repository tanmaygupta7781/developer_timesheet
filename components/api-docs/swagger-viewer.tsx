"use client";

import dynamic from "next/dynamic";
import "swagger-ui-react/swagger-ui.css";

const SwaggerUI = dynamic(() => import("swagger-ui-react"), {
  ssr: false,
  loading: () => <p className="p-6 text-sm text-muted-foreground">Loading API reference…</p>,
});

export function SwaggerViewer() {
  return <SwaggerUI url="/api/openapi" withCredentials />;
}
