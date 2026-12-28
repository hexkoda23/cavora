import Link from "next/link";
import { Eye } from "@/components/Eye";
export default function NotFound() { return <section className="booked"><div className="wrap"><Eye theme="night" open={false} label="A closed eye" /><h1>Nothing to see here</h1><p>That page has moved or never existed.</p><Link className="btn light" href="/">Go to the home page</Link></div></section>; }
