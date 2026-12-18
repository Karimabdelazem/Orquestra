import { PrismaClient } from "@orq-db/auth";
import { hashPassword } from "./password.cjs";

// Invoked only by the local, dev-host-validated administrative CLI.
// Never exposed as an HTTP endpoint or seeded from checked-in credentials.
export async function provisionAdmin(db:PrismaClient,email:string,password:string) {
  const normalized=email.trim().toLowerCase();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)||normalized.length>254||password.length<12||password.length>128)throw new Error("Invalid administrator details");
  const passwordHash=await hashPassword(password);
  return db.$transaction(async tx=>{
    const existing=await tx.account.findFirst({where:{platformRole:"Admin"}});
    if(existing&&existing.email!==normalized)throw new Error("Another administrator already exists");
    const row=await tx.account.upsert({where:{email:normalized},
      create:{email:normalized,name:"Karim",passwordHash,platformRole:"Admin"},
      update:{passwordHash,platformRole:"Admin",deletedAt:null},
      select:{id:true,email:true,platformRole:true}});
    await tx.session.deleteMany({where:{accountId:row.id}});
    return row;
  });
}
