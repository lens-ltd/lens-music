require('dotenv').config();

const { createHash } = require('crypto');
const { Client } = require('pg');
require('ts-node/register/transpile-only');
const { resolveDbSsl } = require('../helpers/database.helper');

// Resolved at runtime: the seeded Admin (ADMIN_EMAIL) owns every imported row.
const OWNER_EMAIL = (process.env.ADMIN_EMAIL || 'info@lens.rw').toLowerCase();
let OWNER_ID = null;

const territories = 'AD,AE,AF,AG,AI,AL,AM,AO,AQ,AR,AS,AT,AU,AW,AX,AZ,BA,BB,BD,BE,BF,BG,BH,BI,BJ,BM,BN,BO,BR,BS,BT,BV,BW,BY,BZ,CA,CC,CD,CF,CG,CH,CI,CK,CL,CM,CN,CO,CR,CU,CV,CX,CY,CZ,DE,DJ,DK,DM,DO,DZ,EC,EE,EG,EH,ER,ES,ET,FI,FJ,FK,FM,FO,FR,GA,GB,GD,GE,GF,GG,GH,GI,GL,GM,GN,GP,GQ,GR,GS,GT,GU,GW,GY,HK,HM,HN,HR,HT,HU,ID,IE,IL,IM,IN,IO,IQ,IR,IS,IT,JE,JM,JO,JP,KE,KG,KH,KI,KM,KN,KP,KR,KW,KY,KZ,LA,LB,LC,LI,LK,LR,LS,LT,LU,LV,LY,MA,MC,MD,ME,MG,MH,MK,ML,MM,MN,MO,MP,MQ,MR,MS,MT,MU,MV,MW,MX,MY,MZ,NA,NC,NE,NF,NG,NI,NL,NO,NP,NR,NU,NZ,OM,PA,PE,PF,PG,PH,PK,PL,PM,PN,PR,PS,PT,PW,PY,QA,RE,RO,RS,RU,RW,SA,SB,SC,SD,SE,SG,SH,SI,SJ,SK,SL,SM,SN,SO,SR,SS,ST,SV,SY,SZ,TC,TD,TF,TG,TH,TJ,TK,TL,TM,TN,TO,TR,TT,TV,TW,TZ,UA,UG,UM,US,UY,UZ,VA,VC,VE,VG,VI,VN,VU,WF,WS,XK,YE,YT,ZA,ZM,ZW'.split(',');

const people = {
  skid: { name: 'Ntwali Joel', displayName: 'Skid', type: 'INDIVIDUAL' },
  phiona: { name: 'Phiona M', displayName: 'Phiona M', type: 'INDIVIDUAL' },
  gang99: { name: '99 Gang', displayName: '99 Gang', type: 'GROUP' },
  sunshine: { name: 'Sunshine Mutesi', displayName: 'Sunshine Mutesi', type: 'INDIVIDUAL' },
  paintedblvck: { name: 'Paintedblvck', displayName: 'Paintedblvck', type: 'INDIVIDUAL' },
  badmanquba: { name: 'Hertier Ibyishaka', displayName: 'BadmanQuba', type: 'INDIVIDUAL' },
  gihanga: { name: 'Thierry Sano Bizimungu', displayName: 'Gihanga', type: 'INDIVIDUAL' },
  confy: { name: 'Confiance Munyaneza', displayName: 'Confy', type: 'INDIVIDUAL' },
  trex: {
    name: 'Muhoza Junior', displayName: 'T-Rex Jr', type: 'INDIVIDUAL',
    profileLinks: [{ type: 'WEBSITE', url: 'https://linktr.ee/juniormuhoza9' }],
  },
  thedicekid: { name: 'Ntare Elijah', displayName: 'thedicekid', type: 'INDIVIDUAL' },
  kidfromkigali: { name: 'Brian Kimonyo', displayName: 'KidFromKigali', type: 'INDIVIDUAL' },
  feggy: { name: 'Feggy', displayName: 'Feggy', type: 'INDIVIDUAL' },
  vinxi: { name: 'Vinxi', displayName: 'Vinxi', type: 'INDIVIDUAL' },
  ivan: { name: 'Ivan Bayingana', displayName: 'Ivan Bayingana', type: 'INDIVIDUAL' },
  manzi: { name: 'Manzi Fleur', displayName: 'Manzi Fleur', type: 'INDIVIDUAL' },
  gatikabisi: { name: 'Umutagatifu Utazwi', displayName: 'Gatikabisi', type: 'INDIVIDUAL' },
  boyyounice: { name: 'Cyusa Ntabana Kelly', displayName: 'boyyounice', type: 'INDIVIDUAL' },
  john: { name: 'John BenAli', displayName: 'John BenAli', type: 'INDIVIDUAL' },
  juno: {
    name: 'Jean Bosco Kwizera', displayName: 'Juno Kizigenza', type: 'INDIVIDUAL',
    profileLinks: [
      { type: 'INSTAGRAM', url: 'https://www.instagram.com/junokizigenza/' },
      { type: 'TIKTOK', url: 'https://www.tiktok.com/@junokizigenza' },
    ],
  },
  bruce: { name: 'Bruce Mukiza', displayName: 'Bruce The 1st', type: 'INDIVIDUAL' },
  bigp: { name: 'Ndamage Percy', displayName: 'Big P', type: 'INDIVIDUAL' },
};

const asset = (uuid, token, createdAt, bytes, durationMs, bitDepth) => ({
  publicId: `tracks/${uuid}/audio/${token}`,
  secureUrl: `https://res.cloudinary.com/drqrwzaba/video/upload/${createdAt.version}/tracks/${uuid}/audio/${token}.wav`,
  createdAt: createdAt.iso,
  bytes,
  durationMs,
  sampleRate: 44100,
  bitDepth,
  channels: 2,
});

const when = (version, iso) => ({ version, iso });

const releases = [
  {
    title: 'The Greatest', upc: '4069977466062', type: 'ALBUM', artist: 'skid',
    releaseDate: '2026-07-21', genre: 'Hip-Hop/Rap', cLine: { year: 2026, owner: 'Joel Ntwali' }, pLine: { year: 2026, owner: 'Lens Music' },
    tracks: [
      ['Intro', null, 'GX8MV2606898', ['skid'], ['phiona'], ['phiona', 'skid'], ['skid'], asset('cc9be3b7-d48e-4c17-b5ed-e14a07c3e1e9','dwdrhqzgo6ow6lc8sv8v',when('v1784264740','2026-07-17T05:05:40Z'),8478798,48065,16)],
      ['Big Steppers', null, 'GX8MV2606899', ['skid','gang99'], [], ['skid'], ['skid'], asset('7e6c5f5c-6d15-45f0-b248-6e0ba8776b53','qpbkckcq90zcana5rzuw',when('v1784265210','2026-07-17T05:13:30Z'),44805784,127000,32)],
      ['The Harvest', null, 'GX8MV2607275', ['skid'], ['sunshine','paintedblvck'], ['skid'], ['skid'], asset('fb25c376-4779-4f4b-ab4f-4d8bfee8c9d1','c01ogzgrs8vrxqhgpex9',when('v1784265424','2026-07-17T05:17:04Z'),48116706,181846,24)],
      ['Umudiho', null, 'GX8MV2607276', ['skid'], ['badmanquba','gihanga'], ['badmanquba','gihanga','skid'], ['skid'], asset('bd4409c5-6775-4001-b018-c44398665f3a','z7i8rxubk9t9rcde8zke',when('v1784265853','2026-07-17T05:24:13Z'),27282276,103107,24)],
      ['Generational', null, 'GX8MV2607277', ['skid'], ['confy'], ['manzi','confy','skid'], ['skid'], asset('933fe842-463a-4e77-9df9-006551c469a0','xe4aqrhb6q24q5ecjg4s',when('v1784266388','2026-07-17T05:33:08Z'),50849724,192175,24)],
      ['Turaje', null, 'GX8MV2607278', ['skid'], ['trex','thedicekid','kidfromkigali'], ['trex','thedicekid','skid','kidfromkigali'], ['skid'], asset('5a68ce7c-4206-4918-9032-348dbc8b1249','ytvecjbh6w1hh7ila2ca',when('v1784267478','2026-07-17T05:51:18Z'),33443442,189588,16)],
      ['October', null, 'GX8MV2607279', ['skid'], ['feggy','vinxi'], ['skid','ivan'], ['skid'], asset('9cb805af-50f6-4072-b66b-16bc961460f7','z7ma6yr4dsivyxdrjno6',when('v1784267629','2026-07-17T05:53:49Z'),30401106,172341,16)],
      ['Yahweh', null, 'GX8MV2607280', ['skid'], [], ['skid'], ['skid'], asset('4af2e24d-2bbc-4a2e-a8a4-c00225d3d378','y6sgwmflqexzxfk9utha',when('v1784268009','2026-07-17T06:00:09Z'),45256140,171035,24)],
      ['Silent', null, 'GX8MV2607281', ['skid'], ['trex','manzi'], ['manzi','skid','trex'], ['skid','trex'], asset('9a746285-6c44-4c39-a996-2b9958d0980b','pgfo6v86rzoxasfwac63',when('v1784268375','2026-07-17T06:06:15Z'),34973074,198260,16)],
      ['Sahara', null, 'GX8MV2607282', ['skid'], ['gatikabisi'], ['skid','gatikabisi'], ['skid'], asset('4b3aaea8-4d45-4636-998e-e480b13b0cd9','xnsmu9rt6uyrnrdvikzk',when('v1784268974','2026-07-17T06:16:14Z'),27313630,154839,16)],
      ['Chosen', null, 'GX8MV2607283', ['skid','boyyounice'], [], ['skid','boyyounice'], ['skid','boyyounice'], asset('17d912b8-c6b5-4176-9c9d-d9ecd1f3aeda','tv4j5idxqsjfvrlenq6w',when('v1784270146','2026-07-17T06:35:46Z'),31876594,180706,16)],
      ['Urugamba', null, 'GX8MV2607284', ['skid'], ['feggy'], ['skid'], ['skid'], asset('26f53fa9-9d6a-43ad-856a-befa41e5ba2f','yq0bzrnr4azygxu9umoc',when('v1784269972','2026-07-17T06:32:52Z'),29635278,168000,16)],
      ['Limitless', 'Interlude', 'GX8MV2607285', ['skid','john'], [], ['skid'], ['john','skid'], asset('e41d28ba-a199-4c0e-b41c-3c44e3934369','adtrkwvrwmkt6phjbnsj',when('v1784270962','2026-07-17T06:49:22Z'),19929706,112980,16)],
      ['Outro', null, 'GX8MV2607286', ['skid'], ['phiona'], ['phiona','skid'], ['phiona','skid'], asset('35d16e2e-b67c-40fa-82fc-349b6e96bf1e','ujsofnmnmthm5fllwoc6',when('v1784271108','2026-07-17T06:51:48Z'),10506318,59559,16)],
      ['Mbali', 'Remix', 'GX8MV2607287', ['skid'], ['juno','bruce'], ['skid','juno','bruce'], ['skid'], asset('7af66bd3-2dff-4215-a2fb-ec80218e085c','z7wahmvr2rugyvf0s7np',when('v1784271194','2026-07-17T06:53:14Z'),60410958,342465,16), ['juno','bruce']],
    ],
  },
  {
    title: 'Ngomijana', upc: '4069977620877', type: 'ALBUM', artist: 'trex',
    releaseDate: '2026-10-28', genre: 'Hip-Hop/Rap', cLine: { year: 2026, owner: '99 Gang' }, pLine: { year: 2026, owner: 'Lens Music' },
    tracks: [
      ["Can't Fear", 'Acoustic', 'GX8MV2617841', ['trex'], [], ['trex'], ['trex'], asset('55242d6e-c54f-4120-aa02-3ef66db59f14','bduysjulfpdweddrlarv',when('v1792940285','2026-10-25T14:58:05Z'),37197036,140571,24)],
      ["Can't Fear", null, 'GX8MV2617842', ['trex'], [], ['trex'], ['trex'], asset('53a4e1d4-988c-45b5-95df-cc70ba646388','s5bjeax0csmp1xemmyw6',when('v1792940466','2026-10-25T15:01:06Z'),36638840,138462,24)],
      ['Paper', null, 'GX8MV2617843', ['trex'], [], ['trex'], ['trex'], asset('eeadad3c-f69e-4641-9423-e46088c4beb2','a4bkthxbdzxd5oy4cxtx',when('v1792940519','2026-10-25T15:01:59Z'),37045776,140000,24)],
      ['Bic', null, 'GX8MV2617844', ['trex'], [], ['trex'], ['trex'], asset('a5b76793-26f4-4417-bccb-6833fda4126e','cxy1e54ga1pd8mvkiuio',when('v1792940703','2026-10-25T15:05:03Z'),43410404,164051,24)],
      ['Love Yourself', null, 'GX8MV2617845', ['trex'], [], ['trex'], ['trex'], asset('8bc9e682-5dc8-4f26-8baf-319006d7e645','auaamnbf9pvkmpkphbn0',when('v1792940842','2026-10-25T15:07:22Z'),24459278,92432,24)],
      ['Coast 2 Coast', null, 'GX8MV2617846', ['trex'], [], ['trex'], ['trex'], asset('bf2f0157-3347-4f9f-b59a-7d55d0e362b3','f9vwmla9y0cgnde0xwfo',when('v1792941106','2026-10-25T15:11:46Z'),38758824,146471,24)],
      ['Ngomijana', null, 'GX8MV2617847', ['trex'], [], ['trex'], ['trex'], asset('01166d88-e40d-4a0a-92be-8e611aeeae29','mttrlmovjvp1w04ep7wb',when('v1792941317','2026-10-25T15:15:17Z'),35756594,135131,24)],
    ],
  },
  {
    title: 'Billions', upc: '4069977620891', type: 'SINGLE', artist: 'bigp', featuredReleaseArtists: ['trex'],
    releaseDate: '2026-10-30', genre: 'Hip-Hop/Rap', cLine: { year: 2026, owner: 'Ndamage Percy' }, pLine: { year: 2026, owner: 'Lens Music' },
    tracks: [
      ['Billions', null, 'GX8MV2617848', ['bigp'], ['trex'], ['bigp','trex'], ['bigp'], asset('fd7e0956-b446-4d2a-b272-a8a49437f8a3','kycof9de9lho0o8vxmt4',when('v1793215720','2026-10-28T19:28:40Z'),33222478,188336,16)],
    ],
  },
];

function dbTimestamp(iso) {
  // created_at is a timestamp-without-time-zone column. Store Kigali wall time
  // so TypeORM serializes it back to the same instant as Cloudinary's UTC time.
  return new Date(new Date(iso).getTime() + (2 * 60 * 60 * 1000))
    .toISOString()
    .replace('T', ' ')
    .replace('Z', '');
}

async function sha256Url(url) {
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error(`Unable to read ${url}: HTTP ${response.status}`);
  const hash = createHash('sha256');
  for await (const chunk of response.body) hash.update(chunk);
  return hash.digest('hex');
}

async function addContributorRole(client, table, ownerColumn, ownerId, contributorId, role, sequence, createdAt) {
  await client.query(
    `INSERT INTO ${table} (${ownerColumn}, contributor_id, role, sequence_number, created_by_id, last_updated_by_id, created_at, updated_at)
     VALUES ($1,$2,$3,$4,$5,$5,$6,$6)
     ON CONFLICT (${ownerColumn}, contributor_id, role) DO NOTHING`,
    [ownerId, contributorId, role, sequence, OWNER_ID, dbTimestamp(createdAt)],
  );
}

// An imported release was delivered outside Lens. It gets what every delivered
// release has (a row per store and a delivery), under the inactive "import"
// partner. Which stores it reached is not recorded: every active store is
// assumed, and the delivery's event says so. Same rows as the
// BackfillImportedDeliveries migration writes for releases imported earlier.
async function recordImportedDelivery(client, releaseId, deliveredDate) {
  await client.query(
    `INSERT INTO delivery_partners (slug,name,kind,is_sandbox,is_active)
     VALUES ('import','Imported (delivered outside Lens)','MANUAL',false,false)
     ON CONFLICT (slug) DO NOTHING`,
  );
  const delivery = await client.query(
    `INSERT INTO deliveries
       (release_id,partner_id,type,status,attempt,idempotency_key,store_ids,queued_at,sent_at,acknowledged_at,created_by_id)
     SELECT $1, p.id, 'INSERT', 'ACKNOWLEDGED', 1, md5($1::text) || md5('import'),
            COALESCE((SELECT array_agg(s.id ORDER BY s.sort_order) FROM stores s WHERE s.is_active), '{}'),
            $2::timestamptz, $2::timestamptz, $2::timestamptz, $3
     FROM delivery_partners p WHERE p.slug = 'import'
     RETURNING id`,
    [releaseId, deliveredDate, OWNER_ID],
  );
  const deliveryId = delivery.rows[0].id;
  await client.query(
    `INSERT INTO release_stores (release_id,store_id,delivery_status,delivery_id,created_by_id)
     SELECT $1, s.id, 'DELIVERED', $2, $3 FROM stores s WHERE s.is_active
     ON CONFLICT (release_id, store_id) DO NOTHING`,
    [releaseId, deliveryId, OWNER_ID],
  );
  await client.query(
    `INSERT INTO delivery_events (delivery_id,source,kind,message,occurred_at)
     VALUES ($1,'IMPORT','IMPORTED','Delivered outside Lens before delivery records were kept. The stores are assumed: every active store.',$2::timestamptz)`,
    [deliveryId, deliveredDate],
  );
}

async function main() {
  const ssl = resolveDbSsl();
  const client = new Client({
    host: process.env.DB_HOST, port: Number(process.env.DB_PORT), user: process.env.DB_USER,
    password: process.env.DB_PASSWORD, database: process.env.DB_NAME, ssl,
  });

  const allAssets = releases.flatMap((release) => release.tracks.map((track) => track[7]));
  console.log(`Computing SHA-256 for ${allAssets.length} existing Cloudinary assets...`);
  let hashedCount = 0;
  for (let index = 0; index < allAssets.length; index += 6) {
    await Promise.all(allAssets.slice(index, index + 6).map(async (audio) => {
      audio.checksum = await sha256Url(audio.secureUrl);
      hashedCount += 1;
      console.log(`Hashed ${hashedCount}/${allAssets.length}: ${audio.publicId}`);
    }));
  }

  await client.connect();
  try {
    await client.query('BEGIN');
    const owner = await client.query(
      `SELECT u.id,u.email,u.name,w.id workspace_id FROM "user" u LEFT JOIN workspaces w ON w.personal_user_id=u.id WHERE lower(u.email)=$1 FOR UPDATE OF u`,
      [OWNER_EMAIL],
    );
    const managesAll = owner.rowCount === 1 && (await client.query(
      `SELECT 1 FROM user_roles ur JOIN role_permissions rp ON rp.role_id=ur.role_id
       JOIN permissions p ON p.id=rp.permission_id
       WHERE ur.user_id=$1 AND p.name='MANAGE_ALL_RELEASES' LIMIT 1`,
      [owner.rows[0].id],
    )).rowCount > 0;
    if (!managesAll) {
      throw new Error(`Owner ${OWNER_EMAIL} does not manage every release (run the seeds first)`);
    }
    OWNER_ID = owner.rows[0].id;
    const workspaceId = owner.rows[0].workspace_id;
    if (!workspaceId) throw new Error(`Owner ${OWNER_EMAIL} has no workspace yet: sign in once, then run this again`);

    const existing = await client.query('SELECT upc FROM releases WHERE upc = ANY($1::varchar[])', [releases.map((r) => r.upc)]);
    if (existing.rowCount) throw new Error(`Import stopped: target UPC already exists (${existing.rows.map((r) => r.upc).join(', ')})`);

    const contributorIds = {};
    for (const [key, person] of Object.entries(people)) {
      const earliest = releases
        .flatMap((release) => release.tracks)
        .filter((track) => [...track[3], ...track[4], ...track[5], ...track[6], ...(track[8] || [])].includes(key))
        .map((track) => track[7].createdAt)
        .sort()[0] || allAssets[0].createdAt;
      const found = await client.query('SELECT id FROM contributors WHERE lower(display_name)=lower($1) ORDER BY created_at LIMIT 1', [person.displayName]);
      if (found.rowCount) contributorIds[key] = found.rows[0].id;
      else {
        const inserted = await client.query(
          `INSERT INTO contributors (name,display_name,type,verification_status,status,profile_links,created_by_id,last_updated_by_id,created_at,updated_at,workspace_id)
           VALUES ($1,$2,$3,'NOT_VERIFIED','ACTIVE',$4::jsonb,$5,$5,$6,$6,$7) RETURNING id`,
          [person.name, person.displayName, person.type, JSON.stringify(person.profileLinks || []), OWNER_ID, dbTimestamp(earliest), workspaceId],
        );
        contributorIds[key] = inserted.rows[0].id;
      }
    }

    const labelFound = await client.query('SELECT id FROM labels WHERE lower(name)=lower($1) ORDER BY created_at LIMIT 1', ['PURPLETAPE Music']);
    let labelId = labelFound.rows[0]?.id;
    if (!labelId) {
      const label = await client.query(
        `INSERT INTO labels (name,country,created_by_id,last_updated_by_id,created_at,updated_at,workspace_id)
         VALUES ('PURPLETAPE Music','RW',$1,$1,$2,$2,$3) RETURNING id`,
        [OWNER_ID, dbTimestamp(allAssets.map((a) => a.createdAt).sort()[0]), workspaceId],
      );
      labelId = label.rows[0].id;
    }

    const genre = await client.query('SELECT id FROM genres WHERE name=$1', ['Hip-Hop/Rap']);
    if (!genre.rowCount) throw new Error('Required genre Hip-Hop/Rap is missing');

    const imported = [];
    for (const release of releases) {
      const releaseCreatedAt = release.tracks.map((track) => track[7].createdAt).sort()[0];
      const insertedRelease = await client.query(
        `INSERT INTO releases
          (title,upc,production_year,catalog_number,type,primary_language,metadata_language,c_line,p_line,original_release_date,digital_release_date,delivered_date,parental_advisory,status,territories,created_by_id,last_updated_by_id,created_at,updated_at,workspace_id)
         VALUES ($1,$2,2026,$3,$4,'rw','en',$5::jsonb,$6::jsonb,$7,$7,$7,'NOT_EXPLICIT','DELIVERED',$8::jsonb,$9,$9,$10,$10,$11)
         RETURNING id`,
        [release.title, release.upc, `LM-${release.upc}`, release.type, JSON.stringify(release.cLine), JSON.stringify(release.pLine), release.releaseDate, JSON.stringify(territories), OWNER_ID, dbTimestamp(releaseCreatedAt), workspaceId],
      );
      const releaseId = insertedRelease.rows[0].id;

      await client.query(
        `INSERT INTO release_labels (release_id,label_id,type,ownership,created_by_id,last_updated_by_id,created_at,updated_at)
         VALUES ($1,$2,'PRIMARY','PURPLETAPE Music',$3,$3,$4,$4)`,
        [releaseId,labelId,OWNER_ID,dbTimestamp(releaseCreatedAt)],
      );
      await client.query(
        `INSERT INTO release_genres (release_id,genre_id,type,created_by_id,last_updated_by_id,created_at,updated_at)
         VALUES ($1,$2,'PRIMARY',$3,$3,$4,$4)`,
        [releaseId,genre.rows[0].id,OWNER_ID,dbTimestamp(releaseCreatedAt)],
      );
      await addContributorRole(client,'release_contributors','release_id',releaseId,contributorIds[release.artist],'PRIMARY_ARTIST',1,releaseCreatedAt);
      for (const [index,key] of (release.featuredReleaseArtists || []).entries()) {
        await addContributorRole(client,'release_contributors','release_id',releaseId,contributorIds[key],'FEATURED_ARTIST',index + 2,releaseCreatedAt);
      }

      for (const [index, track] of release.tracks.entries()) {
        const [title,titleVersion,isrc,primaryArtists,featuredArtists,lyricists,composers,audio,remixers=[]] = track;
        const insertedTrack = await client.query(
          `INSERT INTO tracks
            (release_id,title,title_version,isrc,disc_number,track_number,duration_ms,parental_advisory,primary_language,audio_language,c_line_year,c_line_owner,p_line_year,p_line_owner,status,created_by_id,last_updated_by_id,created_at,updated_at)
           VALUES ($1,$2,$3,$4,1,$5,$6,'NOT_EXPLICIT','rw','rw',$7,$8,$9,$10,'DRAFT',$11,$11,$12,$12) RETURNING id`,
          [releaseId,title,titleVersion,isrc,index+1,audio.durationMs,release.cLine.year,release.cLine.owner,release.pLine.year,release.pLine.owner,OWNER_ID,dbTimestamp(audio.createdAt)],
        );
        const trackId = insertedTrack.rows[0].id;
        for (const [seq,key] of primaryArtists.entries()) await addContributorRole(client,'track_contributors','track_id',trackId,contributorIds[key],'PRIMARY_ARTIST',seq+1,audio.createdAt);
        for (const [seq,key] of featuredArtists.entries()) await addContributorRole(client,'track_contributors','track_id',trackId,contributorIds[key],'FEATURED_ARTIST',seq+1,audio.createdAt);
        for (const [seq,key] of lyricists.entries()) await addContributorRole(client,'track_contributors','track_id',trackId,contributorIds[key],'LYRICIST',seq+1,audio.createdAt);
        for (const [seq,key] of composers.entries()) await addContributorRole(client,'track_contributors','track_id',trackId,contributorIds[key],'COMPOSER',seq+1,audio.createdAt);
        for (const [seq,key] of remixers.entries()) await addContributorRole(client,'track_contributors','track_id',trackId,contributorIds[key],'REMIXER',seq+1,audio.createdAt);

        await client.query(
          `INSERT INTO audio_files
            (track_id,file_type,storage_path,cloudinary_public_id,file_size_bytes,checksum_sha256,sample_rate,bit_depth,channels,duration_ms,is_primary,uploaded_at,uploaded_by_id,created_by_id,last_updated_by_id,created_at,updated_at)
           VALUES ($1,'ORIGINAL',$2,$3,$4,$5,$6,$7,$8,$9,true,$10,$11,$11,$11,$12,$12)`,
          [trackId,audio.secureUrl,audio.publicId,audio.bytes,audio.checksum,audio.sampleRate,audio.bitDepth,audio.channels,audio.durationMs,audio.createdAt,OWNER_ID,dbTimestamp(audio.createdAt)],
        );
      }
      await recordImportedDelivery(client, releaseId, release.releaseDate);
      imported.push({ releaseId, title: release.title, upc: release.upc, tracks: release.tracks.length });
    }

    await client.query('COMMIT');
    console.log(JSON.stringify({ owner: owner.rows[0], imported }, null, 2));
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
