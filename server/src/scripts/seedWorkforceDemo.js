/** Explicit CLI command only. Never imported or run when starting the production server. */
import mongoose from 'mongoose';
import { validateDemoSeedConfig, DEMO_PASSWORD } from '../services/workforceDemoRules.js';
import { seedWorkforceDemo } from '../services/workforceDemoSeed.js';

const now=new Date();
const {dbName,from}=validateDemoSeedConfig(process.env,now); // guard before connecting
try {
  await mongoose.connect(process.env.MONGO_URI,{serverSelectionTimeoutMS:10000});
  if(mongoose.connection.name!==dbName) throw Error('Connected database does not match the dedicated demo database.');
  const result=await seedWorkforceDemo({from,now});
  console.log('Workforce demo seed complete:',result);
  console.log('New demo logins: DEMOADMIN, DEMOMGR001–003, DEMOEMP001–050. Password:',DEMO_PASSWORD);
  console.log('Demo only. Never reuse these accounts or this database for production.');
} finally {
  await mongoose.disconnect();
}
