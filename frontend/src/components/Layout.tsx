import { Outlet } from "react-router-dom";
import BrandBar from "./BrandBar";
import TopNav from "./TopNav";
import Footer from "./Footer";
import { MobileHeader, MobileTabBar } from "./MobileShell";
import { useIsMobile } from "../hooks/useIsMobile";
import { useSyncWatcher } from "../hooks/useSyncWatcher";

export default function Layout() {
  const isMobile = useIsMobile();
  useSyncWatcher();

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        // dvh tracks iOS Safari's collapsing toolbars
        height: isMobile ? "100dvh" : "100vh",
        background: "var(--bg-page)",
      }}
    >
      {isMobile ? <MobileHeader /> : <BrandBar />}
      {!isMobile && <TopNav />}
      <main style={{ flex: 1, overflow: "auto", overscrollBehavior: "contain" }}>
        <Outlet />
      </main>
      {isMobile ? <MobileTabBar /> : <Footer />}
    </div>
  );
}
