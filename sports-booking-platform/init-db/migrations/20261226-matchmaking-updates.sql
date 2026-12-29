-- matchmaking_db
ALTER TABLE anonymous_player_reviews ALTER COLUMN voted_skill_level DROP NOT NULL;
ALTER TABLE team_lobbies ADD COLUMN IF NOT EXISTS schedule_changed boolean NOT NULL DEFAULT false;
