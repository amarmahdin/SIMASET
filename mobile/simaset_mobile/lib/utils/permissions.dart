// Utility functions for permission checking
// Similar to frontend/src/utils/permissions.js

// Check if user has specific permission
/// @param userPermissions - List of user's permissions from backend
/// @param permission - Permission to check (e.g., 'view users', 'create car')
/// @param userRole - User's role (e.g., 'Superadmin', 'Employee')
/// @returns true if user has permission
bool hasPermission(
  List<dynamic> userPermissions,
  String permission,
  String? userRole,
) {
  // Superadmin has all permissions
  if (userRole == 'Superadmin') {
    return true;
  }

  // Check if user has the specific permission
  if (userPermissions.isEmpty) return false;
  return userPermissions.any(
    (perm) => perm.toString().toLowerCase() == permission.toLowerCase(),
  );
}

// Check if user has any of the specified permissions
/// @param userPermissions - List of user's permissions from backend
/// @param permissions - List of permissions to check
/// @param userRole - User's role
/// @returns true if user has any of the permissions
bool hasAnyPermission(
  List<dynamic> userPermissions,
  List<String> permissions,
  String? userRole,
) {
  // Superadmin has all permissions
  if (userRole == 'Superadmin') {
    return true;
  }

  // Check if user has any of the specified permissions
  return permissions.any(
    (perm) => hasPermission(userPermissions, perm, userRole),
  );
}

// Check if user has all of the specified permissions
/// @param userPermissions - List of user's permissions from backend
/// @param permissions - List of permissions to check
/// @param userRole - User's role
/// @returns true if user has all permissions
bool hasAllPermissions(
  List<dynamic> userPermissions,
  List<String> permissions,
  String? userRole,
) {
  // Superadmin has all permissions
  if (userRole == 'Superadmin') {
    return true;
  }

  // Check if user has all of the specified permissions
  return permissions.every(
    (perm) => hasPermission(userPermissions, perm, userRole),
  );
}

// Check if user can access a specific menu
/// @param userPermissions - List of user's permissions from backend
/// @param menuPermission - Menu permission to check
/// @param userRole - User's role
/// @returns true if user can access menu
bool canAccessMenu(
  List<dynamic> userPermissions,
  String menuPermission,
  String? userRole,
) {
  return hasPermission(userPermissions, menuPermission, userRole);
}

// Check if user can perform a specific action
/// @param userPermissions - List of user's permissions from backend
/// @param actionPermission - Action permission to check
/// @param userRole - User's role
/// @returns true if user can perform action
bool canPerformAction(
  List<dynamic> userPermissions,
  String actionPermission,
  String? userRole,
) {
  return hasPermission(userPermissions, actionPermission, userRole);
}

// Get user's accessible menus based on permissions
/// @param userPermissions - List of user's permissions from backend
/// @param userRole - User's role
/// @returns List of accessible menu permissions
List<String> getAccessibleMenus(
  List<dynamic> userPermissions,
  String? userRole,
) {
  if (userRole == 'Superadmin') {
    return [
      'users menu',
      'roles menu',
      'cars menu',
      'requests menu',
      'my request menu',
      'car coordinators menu',
      'drivers menu',
    ];
  }

  const menuPermissions = [
    'users menu',
    'roles menu',
    'cars menu',
    'requests menu',
    'my request menu',
    'car coordinators menu',
    'drivers menu',
  ];

  return menuPermissions
      .where((menu) => hasPermission(userPermissions, menu, userRole))
      .toList();
}

/// Check if user has finance access (Finance, Superadmin, Administrator, HRD)
/// @param userRole - User's role
/// @returns true if user can access finance features
bool hasFinanceAccess(String? userRole) {
  if (userRole == null) return false;
  final roleLower = userRole.toLowerCase();
  return roleLower == 'finance' ||
         roleLower == 'superadmin' ||
         roleLower == 'administrator' ||
         roleLower == 'human resource development';
}

/// Check if user is admin role (Superadmin, Administrator)
/// @param userRole - User's role
/// @returns true if user is admin
bool isAdminRole(String? userRole) {
  if (userRole == null) return false;
  final roleLower = userRole.toLowerCase();
  return roleLower == 'superadmin' || roleLower == 'administrator';
}