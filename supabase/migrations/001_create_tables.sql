-- Create organizations table
CREATE TABLE IF NOT EXISTS organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  members UUID[] DEFAULT ARRAY[]::UUID[],
  settings JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create profiles table
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  platform VARCHAR(50) NOT NULL CHECK (platform IN ('google', 'x', 'github', 'facebook', 'linkedin')),
  email VARCHAR(255),
  status VARCHAR(50) NOT NULL DEFAULT 'needs_login' CHECK (status IN ('active', 'expired', 'needs_login', 'rate_limited')),
  browser_data_url TEXT,
  session_metadata JSONB,
  settings JSONB DEFAULT '{}',
  usage_count INTEGER DEFAULT 0,
  last_used TIMESTAMPTZ,
  last_verified TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  shared_with UUID[] DEFAULT ARRAY[]::UUID[],
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  UNIQUE(user_id, name)
);

-- Create browser_contexts table for storing encrypted session data
CREATE TABLE IF NOT EXISTS browser_contexts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  cookies JSONB,
  local_storage JSONB,
  session_storage JSONB,
  encrypted_data TEXT, -- For storing encrypted browser data
  compression_type VARCHAR(20),
  size_bytes INTEGER,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(profile_id)
);

-- Create profile_health_logs table
CREATE TABLE IF NOT EXISTS profile_health_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  is_healthy BOOLEAN NOT NULL,
  auth_status VARCHAR(50) CHECK (auth_status IN ('authenticated', 'unauthenticated', 'unknown')),
  cookies_valid BOOLEAN,
  session_valid BOOLEAN,
  issues TEXT[],
  checked_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create usage_logs table
CREATE TABLE IF NOT EXISTS usage_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action VARCHAR(255) NOT NULL,
  project_data JSONB,
  success BOOLEAN NOT NULL,
  error_message TEXT,
  duration_ms INTEGER,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create indexes for better performance
CREATE INDEX idx_profiles_user_id ON profiles(user_id);
CREATE INDEX idx_profiles_organization_id ON profiles(organization_id);
CREATE INDEX idx_profiles_status ON profiles(status);
CREATE INDEX idx_browser_contexts_profile_id ON browser_contexts(profile_id);
CREATE INDEX idx_profile_health_logs_profile_id ON profile_health_logs(profile_id);
CREATE INDEX idx_usage_logs_profile_id ON usage_logs(profile_id);
CREATE INDEX idx_usage_logs_user_id ON usage_logs(user_id);
CREATE INDEX idx_usage_logs_created_at ON usage_logs(created_at);

-- Create view for profile statistics
CREATE OR REPLACE VIEW profile_stats AS
SELECT
  p.id as profile_id,
  p.name as profile_name,
  p.platform,
  p.status,
  COUNT(ul.id) as total_uses,
  AVG(CASE WHEN ul.success THEN 1 ELSE 0 END)::DECIMAL(5,2) as success_rate,
  AVG(ul.duration_ms) as avg_duration_ms,
  COUNT(CASE WHEN ul.created_at > NOW() - INTERVAL '30 days' THEN 1 END) as last_30_days_uses
FROM profiles p
LEFT JOIN usage_logs ul ON p.id = ul.profile_id
GROUP BY p.id, p.name, p.platform, p.status;

-- Create function to get shared profiles
CREATE OR REPLACE FUNCTION get_shared_profiles(p_user_id UUID)
RETURNS SETOF profiles AS $$
BEGIN
  RETURN QUERY
  SELECT p.*
  FROM profiles p
  WHERE p.user_id = p_user_id
     OR p_user_id = ANY(p.shared_with)
     OR p.organization_id IN (
       SELECT id FROM organizations
       WHERE owner_id = p_user_id
          OR p_user_id = ANY(members)
     )
  ORDER BY p.name;
END;
$$ LANGUAGE plpgsql;

-- Create function to clean expired contexts
CREATE OR REPLACE FUNCTION clean_expired_contexts()
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM browser_contexts
  WHERE expires_at < NOW()
  RETURNING COUNT(*) INTO deleted_count;

  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql;

-- Enable Row Level Security
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE browser_contexts ENABLE ROW LEVEL SECURITY;
ALTER TABLE profile_health_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE usage_logs ENABLE ROW LEVEL SECURITY;

-- Create RLS policies for organizations
CREATE POLICY "Users can view their organizations" ON organizations
  FOR SELECT USING (
    auth.uid() = owner_id OR
    auth.uid() = ANY(members)
  );

CREATE POLICY "Owners can update their organizations" ON organizations
  FOR UPDATE USING (auth.uid() = owner_id);

CREATE POLICY "Users can create organizations" ON organizations
  FOR INSERT WITH CHECK (auth.uid() = owner_id);

CREATE POLICY "Owners can delete their organizations" ON organizations
  FOR DELETE USING (auth.uid() = owner_id);

-- Create RLS policies for profiles
CREATE POLICY "Users can view their own and shared profiles" ON profiles
  FOR SELECT USING (
    auth.uid() = user_id OR
    auth.uid() = ANY(shared_with) OR
    organization_id IN (
      SELECT id FROM organizations
      WHERE auth.uid() = owner_id OR auth.uid() = ANY(members)
    )
  );

CREATE POLICY "Users can create their own profiles" ON profiles
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own profiles" ON profiles
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own profiles" ON profiles
  FOR DELETE USING (auth.uid() = user_id);

-- Create RLS policies for browser_contexts
CREATE POLICY "Users can view contexts of accessible profiles" ON browser_contexts
  FOR SELECT USING (
    profile_id IN (
      SELECT id FROM profiles
      WHERE auth.uid() = user_id OR
            auth.uid() = ANY(shared_with) OR
            organization_id IN (
              SELECT id FROM organizations
              WHERE auth.uid() = owner_id OR auth.uid() = ANY(members)
            )
    )
  );

CREATE POLICY "Users can manage contexts of their profiles" ON browser_contexts
  FOR ALL USING (
    profile_id IN (
      SELECT id FROM profiles WHERE auth.uid() = user_id
    )
  );

-- Create RLS policies for profile_health_logs
CREATE POLICY "Users can view health logs of accessible profiles" ON profile_health_logs
  FOR SELECT USING (
    profile_id IN (
      SELECT id FROM profiles
      WHERE auth.uid() = user_id OR
            auth.uid() = ANY(shared_with) OR
            organization_id IN (
              SELECT id FROM organizations
              WHERE auth.uid() = owner_id OR auth.uid() = ANY(members)
            )
    )
  );

CREATE POLICY "Users can create health logs for their profiles" ON profile_health_logs
  FOR INSERT WITH CHECK (
    profile_id IN (
      SELECT id FROM profiles WHERE auth.uid() = user_id
    )
  );

-- Create RLS policies for usage_logs
CREATE POLICY "Users can view their own usage logs" ON usage_logs
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own usage logs" ON usage_logs
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Create triggers for updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_organizations_updated_at BEFORE UPDATE ON organizations
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_profiles_updated_at BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_browser_contexts_updated_at BEFORE UPDATE ON browser_contexts
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();