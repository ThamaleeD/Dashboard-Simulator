import type { Metadata } from "next";
import { IBM_Plex_Sans, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";
import "./space.css";
import "./guards.css";
import "./trees.css";
import "./dash.css";
import Nav from "@/components/Nav";

const sans = IBM_Plex_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-sans" });
const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-mono" });

export const metadata: Metadata = {
  title: "IDS Simulator · Explainable AI for unseen network attacks",
  description:
    "An interactive look at why an XGBoost intrusion detector misses unseen attacks on NSL-KDD, and whether its SHAP explanations can still be trusted. COMP 3710, Thompson Rivers University.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body>
        <Nav />
        <main>{children}</main>
        <footer className="footer">
          <div className="wrap footer-grid">
            <div>
              <h4>Project</h4>
              <p>Explainable AI Framework for Unknown Network Attack Detection and Attribution.</p>
              <p>COMP 3710 Applied AI, Thompson Rivers University.</p>
            </div>
            <div>
              <h4>Data</h4>
              <p>NSL-KDD (KDDTrain+ and KDDTest+), Canadian Institute for Cybersecurity, University of New Brunswick.</p>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
