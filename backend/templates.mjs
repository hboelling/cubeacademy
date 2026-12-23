const field=(type,more={})=>({type,...more});
const enumField=values=>field('enum',{options:values.map(value=>({value,label:value}))});
const ref=targetTemplate=>field('reference',{targetTemplate,displayField:'name',cardinality:'one',resolution:'snapshot',onDelete:'restrict',validateExists:true});
const template=(key,name,properties)=>({_id:'cubeacademy.'+key,name,key,version:'1.0',properties});
export const legacyPlayerTemplate=template('players','Spieler',{email:field('email',{required:true}),passwordHash:field('text',{writeOnly:true}),state:enumField(['Ausstehend','Aktiv','Gesperrt']),confirmHash:field('text',{writeOnly:true}),confirmExpiresAt:field('number'),confirmSentAt:field('number'),resetHash:field('text',{writeOnly:true}),resetExpiresAt:field('number'),resetSentAt:field('number'),authVersion:field('integer'),createdAt:field('number'),updatedAt:field('number')});
export const playerTemplate={...legacyPlayerTemplate,version:'1.1',properties:{...legacyPlayerTemplate.properties,state:enumField(['Ausstehend','Aktiv','Gesperrt','LöschungBeantragt']),rankingVisible:field('boolean'),deletionRequestedAt:field('number')}};
export const legacyCompetitionTemplate=template('competitionEvents','Wettbewerbsveranstaltung',{kind:enumField(['daily','tournament']),state:enumField(['Offen']),startsAt:field('number'),endsAt:field('number'),rounds:field('json'),players:field('json'),revision:field('integer')});
export const competitionTemplate={...legacyCompetitionTemplate,version:'1.1',properties:{...legacyCompetitionTemplate.properties,registrationClosed:field('boolean')}};
export const legacySettingsTemplate=template('adminSettings','Admin Einstellungen',{registrationPaused:field('boolean'),revision:field('integer')});
export const settingsTemplate={...legacySettingsTemplate,version:'1.1',properties:{...legacySettingsTemplate.properties,invites:field('json')}};
export const definitions=[
 {name:'adminSecurity',indexes:['player'],template:template('adminSecurity','Admin MFA',{player:ref('players'),lastStep:field('number'),secretVersion:field('text',{writeOnly:true}),sessionBinding:field('text',{writeOnly:true}),expiresAt:field('number')})},
 {name:'adminAudit',indexes:['state','createdAt'],template:template('adminAudit','Admin Audit',{action:field('text'),actorKey:field('text'),targetKey:field('text'),state:enumField(['Begonnen','Erfolgreich','Prüfen']),createdAt:field('number'),finishedAt:field('number')})},
 {name:'adminSettings',indexes:[],template:settingsTemplate},
 {name:'physicalSessions',indexes:['player'],template:template('physicalSessions','Physischer Würfel Lernstand',{player:ref('players'),session:field('json'),revision:field('integer'),lastActionId:field('text'),updatedAt:field('number')})},
 {name:'competitionEvents',indexes:['kind','endsAt'],template:competitionTemplate},
 {name:'competitionRecords',indexes:['player'],template:template('competitionRecords','Wettbewerbsrekorde',{player:ref('players'),pending:field('json'),records:field('json'),updatedAt:field('number')})},
 {name:'academyConfig',indexes:[],template:template('academyConfig','Academy Konfiguration',{schemaVersion:field('integer'),state:enumField(['Aktiv'])})},
 {name:'players',indexes:['email','state'],template:playerTemplate},
 {name:'sessions',indexes:['player','expiresAt'],template:template('sessions','Anmeldesitzung',{player:ref('players'),authVersion:field('integer'),state:enumField(['Aktiv','Widerrufen']),expiresAt:field('number'),createdAt:field('number')})},
 {name:'playerProgress',indexes:['player'],template:template('playerProgress','Spielerfortschritt',{player:ref('players'),profile:field('json'),run:field('json'),revision:field('integer'),lastActionId:field('text'),updatedAt:field('number')})},
 {name:'duels',indexes:['state','expiresAt'],template:template('duels','Cube Duell',{state:enumField(['Wartend','Aktiv','Beendet','Abgebrochen']),revision:field('integer'),createdAt:field('number'),expiresAt:field('number'),startsAt:field('number'),endedAt:field('number'),endReason:field('text'),winner:field('number'),scramble:field('json'),players:field('json')})}
];
