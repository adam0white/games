// Only Node drivers wait at module scope. The page waits inside start().
import { jobsReady } from './jobs/index.js';
await jobsReady;
export { roster, list, companySize, loadJobs } from './jobs/index.js';
