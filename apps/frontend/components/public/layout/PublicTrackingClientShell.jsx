"use client";

import dynamic from "next/dynamic";

const QueueEventTrackingClient = dynamic(
  () => import("@/components/public/tracking/QueueEventTrackingClient"),
  { ssr: false },
);
const VisitorTrackingClient = dynamic(
  () => import("@/components/public/tracking/VisitorTrackingClient"),
  { ssr: false },
);

export default function PublicTrackingClientShell({ queueTrackingEnabled = false }) {
  return queueTrackingEnabled ? <QueueEventTrackingClient /> : <VisitorTrackingClient />;
}
