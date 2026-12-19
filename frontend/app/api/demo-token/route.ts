import {NextResponse} from "next/server";
export function GET(){return NextResponse.json({code:"DEMO_AUTH_DISABLED"},{status:404});}
