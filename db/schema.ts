import { sqliteTable, text, integer, real, primaryKey, uniqueIndex, index } from 'drizzle-orm/sqlite-core';
export const users = sqliteTable('users', {
  id:text('id').primaryKey(), name:text('name').notNull(), zone:text('zone').notNull(),
  targets:text('targets').notNull(), split:text('split').notNull(), blacklist:text('blacklist').notNull(),
  createdAt:text('created_at').notNull(), updatedAt:text('updated_at').notNull(),
});
export const days = sqliteTable('days', {
  userId:text('user_id').notNull().references(()=>users.id), day:text('day').notNull(),
  targets:text('targets').notNull(), plannedSplit:text('planned_split').notNull(),
  steps:integer('steps').notNull().default(0), stepSource:text('step_source').notNull().default('manual'),
  frozen:integer('frozen').notNull().default(0), ruleVersion:integer('rule_version').notNull().default(1),
},t=>[primaryKey({columns:[t.userId,t.day]})]);
export const activity = sqliteTable('activity', {
  id:text('id').primaryKey(),userId:text('user_id').notNull().references(()=>users.id),day:text('day').notNull(),
  type:text('type').notNull(),title:text('title').notNull(),minutes:real('minutes').notNull().default(0),
  calories:real('calories').notNull().default(0),protein:real('protein').notNull().default(0),carbs:real('carbs').notNull().default(0),fat:real('fat').notNull().default(0),
  nutrition:text('nutrition'),
  source:text('source').notNull(),sourceId:text('source_id').notNull(),at:text('at').notNull(),createdAt:text('created_at').notNull(),removedAt:text('removed_at'),
},t=>[uniqueIndex('activity_source_unique').on(t.userId,t.source,t.sourceId),index('activity_user_day').on(t.userId,t.day)]);
export const leagues = sqliteTable('leagues', {id:text('id').primaryKey(),name:text('name').notNull(),ownerId:text('owner_id').notNull().references(()=>users.id),inviteHash:text('invite_hash').notNull(),createdAt:text('created_at').notNull()});
export const members = sqliteTable('members', {leagueId:text('league_id').notNull().references(()=>leagues.id),userId:text('user_id').notNull().references(()=>users.id),joinedAt:text('joined_at').notNull()},t=>[primaryKey({columns:[t.leagueId,t.userId]})]);
export const reviews = sqliteTable('reviews', {
  id:text('id').primaryKey(),eventId:text('event_id').notNull().references(()=>activity.id),leagueId:text('league_id').notNull().references(()=>leagues.id),
  userId:text('user_id').notNull().references(()=>users.id),reason:text('reason').notNull(),evidence:text('evidence').notNull(),
  status:text('status').notNull().default('pending'),reviewerId:text('reviewer_id'),note:text('note'),createdAt:text('created_at').notNull(),reviewedAt:text('reviewed_at'),
},t=>[uniqueIndex('review_event_unique').on(t.eventId)]);
export const focusSessions = sqliteTable('focus_sessions', {
  userId:text('user_id').primaryKey().references(()=>users.id),id:text('id').notNull(),title:text('title').notNull(),duration:integer('duration').notNull(),
  status:text('status').notNull(),startedAt:integer('started_at'),elapsed:integer('elapsed').notNull().default(0),intervals:text('intervals').notNull(),version:integer('version').notNull().default(0),
});
export const challenges = sqliteTable('challenges', {id:text('id').primaryKey(),leagueId:text('league_id').notNull().references(()=>leagues.id),creatorId:text('creator_id').notNull().references(()=>users.id),title:text('title').notNull(),metric:text('metric').notNull(),target:real('target').notNull(),startDay:text('start_day').notNull(),endDay:text('end_day').notNull(),createdAt:text('created_at').notNull()});
export const favorites = sqliteTable('favorites', {id:text('id').primaryKey(),userId:text('user_id').notNull().references(()=>users.id),title:text('title').notNull(),nutrition:text('nutrition').notNull(),createdAt:text('created_at').notNull()});
export const connections = sqliteTable('connections', {userId:text('user_id').notNull().references(()=>users.id),provider:text('provider').notNull(),secret:text('secret').notNull(),settings:text('settings').notNull(),lastSync:text('last_sync')},t=>[primaryKey({columns:[t.userId,t.provider]})]);
export const audit = sqliteTable('audit', {id:text('id').primaryKey(),userId:text('user_id').notNull(),action:text('action').notNull(),detail:text('detail').notNull(),at:text('at').notNull()},t=>[index('audit_user').on(t.userId)]);
export const limits = sqliteTable('limits', {key:text('key').primaryKey(),count:integer('count').notNull().default(0)});
