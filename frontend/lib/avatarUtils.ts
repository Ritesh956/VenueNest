export function generateAvatarUrl(name: string): string {
  // Get the first letter of the name
  const initial = name.charAt(0).toUpperCase();

  const colors = [
    '3B82F6', // blue
    '8B5CF6', // purple
    'EC4899', // pink
    'F59E0B', // amber
    '10B981', // emerald
    '06B6D4', // cyan
    'EF4444', // red
    '6366F1', // indigo
  ];

  // Use name hash to consistently select a color
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = ((hash << 5) - hash) + name.charCodeAt(i);
    hash = hash & hash;
  }
  const colorIndex = Math.abs(hash) % colors.length;
  const backgroundColor = colors[colorIndex];

  // Use DiceBear Avatars API with initials style
  return `https://api.dicebear.com/7.x/initials/svg?seed=${initial}&backgroundColor=${backgroundColor}&fontSize=50`;
}

interface AvatarUserLike {
  first_name?: string;
  last_name?: string;
  username?: string;
  profile_image?: string | null;
}

export function getUserAvatarUrl(user: AvatarUserLike): string {
  if (user.profile_image) {
    return user.profile_image;
  }

  const fullName = `${user.first_name || ''} ${user.last_name || ''}`.trim();
  return generateAvatarUrl(fullName || user.username || 'User');
}

export function getInitials(firstName: string, lastName: string): string {
  return `${firstName[0]}${lastName[0]}`.toUpperCase();
}
