const D = require('./lib/data');
const cloud = require('./lib/cloud');
async function main() {
  if (await cloud.init()) {
    cloud.bind(D.db);
    const remote = await cloud.pull();
    if (remote) D.applyRemote(remote);
  }
  for (const u of Object.values(D.db.users)) {
    if (['bachiraa','tun_big3','laviniaa'].includes(u.username.toLowerCase())) {
      console.log(u.username, u.id, 'level', u.level, 'xp', u.xp);
    }
  }
  console.log('total users', Object.keys(D.db.users).length);
  const tun = Object.values(D.db.users).find(u => u.username.toLowerCase() === 'tun_big3');
  console.log('tun_big3 exists:', !!tun);
  process.exit(0);
}
main().catch(e=>{console.error(e);process.exit(1);});