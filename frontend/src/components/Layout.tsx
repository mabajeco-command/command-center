import { Outlet } from "react-router-dom";
import BrandBar from "./BrandBar";
import TopNav from "./TopNav";
import Footer from "./Footer";

export default function Layout() {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100vh",
        background: "var(--bg-page)",
      }}
    >
      <BrandBar />
      <TopNav />
      <main style={{ flex: 1, overflow: "auto" }}>
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
