import type {Metadata} from "next";
import "./globals.css";

export const metadata:Metadata={title:"Venue Lens",description:"Multimodal visual grounding and voice analysis for event layouts."};
export default function Layout({children}:{children:React.ReactNode}){
  return <html lang="en"><body>{children}</body></html>;
}
