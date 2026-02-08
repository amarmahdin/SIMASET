// Utility functions for permission management
// This file provides consistent permission checking across the application

/**
 * Check if user has specific permission
 * @param {Array} userPermissions - Array of user's permissions
 * @param {string} permission - Permission to check
 * @param {string} userRole - User's role
 * @returns {boolean} - True if user has permission
 */
export const hasPermission = (userPermissions, permission, userRole = null) => {
  // Superadmin has all permissions
  if (userRole === 'Superadmin') {
    return true;
  }
  
  // Check if user has the specific permission
  return userPermissions && userPermissions.includes(permission);
};

/**
 * Check if user has any of the specified permissions
 * @param {Array} userPermissions - Array of user's permissions
 * @param {Array} permissions - Array of permissions to check
 * @param {string} userRole - User's role
 * @returns {boolean} - True if user has any of the permissions
 */
export const hasAnyPermission = (userPermissions, permissions, userRole = null) => {
  // Superadmin has all permissions
  if (userRole === 'Superadmin') {
    return true;
  }
  
  // Check if user has any of the specified permissions
  return userPermissions && permissions.some(permission => userPermissions.includes(permission));
};

/**
 * Check if user has all of the specified permissions
 * @param {Array} userPermissions - Array of user's permissions
 * @param {Array} permissions - Array of permissions to check
 * @param {string} userRole - User's role
 * @returns {boolean} - True if user has all permissions
 */
export const hasAllPermissions = (userPermissions, permissions, userRole = null) => {
  // Superadmin has all permissions
  if (userRole === 'Superadmin') {
    return true;
  }
  
  // Check if user has all of the specified permissions
  return userPermissions && permissions.every(permission => userPermissions.includes(permission));
};

/**
 * Get permission groups for UI display
 * @returns {Object} - Permission groups configuration
 */
export const getPermissionGroups = () => {
  return {
    DASHBOARD_MANAGEMENT: {
      name: 'Dashboard Management',
      permissions: [
        'view count users',
        'view count total request', 
        'view count cars',
        'view count pending request'
      ]
    },
    USER_MANAGEMENT: {
      name: 'User Management',
      permissions: [
        'users menu',
        'edit user',
        'view users',
        'show user',
        'create user',
        'delete user'
      ]
    },
    ROLES_MANAGEMENT: {
      name: 'Roles Management',
      permissions: [
        'roles menu',
        'edit role',
        'view roles',
        'show role',
        'create role',
        'delete role'
      ]
    },
    CARS_MANAGEMENT: {
      name: 'Cars Management',
      permissions: [
        'cars menu',
        'edit car',
        'view cars',
        'show car',
        'create car',
        'delete car'
      ]
    },
    CAR_REQUEST_MANAGEMENT: {
      name: 'Car Request Management',
      permissions: [
        'requests menu',
        'edit request',
        'view request',
        'detail request',
        'create request',
        'delete request'
      ]
    },
    MY_CAR_REQUEST_MANAGEMENT: {
      name: 'My Car Request Management',
      permissions: [
        'my request menu',
        'my create request',
        'my delete request',
        'my view request',
        'my edit request',
        'my request history',
        'my detail request',
        'view pengajuan'
      ]
    },
    CAR_COORDINATORS_MANAGEMENT: {
      name: 'Car Coordinators Management',
      permissions: [
        'car coordinators menu',
        'view drivers'
      ]
    },
    DRIVERS_MANAGEMENT: {
      name: 'Drivers Management',
      permissions: [
        'drivers menu',
        'view drivers dashboard'
      ]
    }
  };
};

/**
 * Check if user can access a specific menu
 * @param {Array} userPermissions - Array of user's permissions
 * @param {string} menuPermission - Menu permission to check
 * @param {string} userRole - User's role
 * @returns {boolean} - True if user can access menu
 */
export const canAccessMenu = (userPermissions, menuPermission, userRole = null) => {
  return hasPermission(userPermissions, menuPermission, userRole);
};

/**
 * Check if user can perform a specific action
 * @param {Array} userPermissions - Array of user's permissions
 * @param {string} actionPermission - Action permission to check
 * @param {string} userRole - User's role
 * @returns {boolean} - True if user can perform action
 */
export const canPerformAction = (userPermissions, actionPermission, userRole = null) => {
  return hasPermission(userPermissions, actionPermission, userRole);
};

/**
 * Get user's accessible menus based on permissions
 * @param {Array} userPermissions - Array of user's permissions
 * @param {string} userRole - User's role
 * @returns {Array} - Array of accessible menu permissions
 */
export const getAccessibleMenus = (userPermissions, userRole = null) => {
  if (userRole === 'Superadmin') {
    return [
      'users menu',
      'roles menu', 
      'cars menu',
      'requests menu',
      'my request menu',
      'car coordinators menu',
      'drivers menu'
    ];
  }
  
  const menuPermissions = [
    'users menu',
    'roles menu',
    'cars menu', 
    'requests menu',
    'my request menu',
    'car coordinators menu',
    'drivers menu'
  ];
  
  return menuPermissions.filter(menu => hasPermission(userPermissions, menu, userRole));
};

/**
 * Get user's accessible actions for a specific resource
 * @param {Array} userPermissions - Array of user's permissions
 * @param {string} resource - Resource type (users, roles, cars, etc.)
 * @param {string} userRole - User's role
 * @returns {Object} - Object with accessible actions
 */
export const getAccessibleActions = (userPermissions, resource, userRole = null) => {
  const actionMappings = {
    users: {
      view: 'view users',
      create: 'create user',
      edit: 'edit user',
      delete: 'delete user',
      show: 'show user'
    },
    roles: {
      view: 'view roles',
      create: 'create role', 
      edit: 'edit role',
      delete: 'delete role',
      show: 'show role'
    },
    cars: {
      view: 'view cars',
      create: 'create car',
      edit: 'edit car', 
      delete: 'delete car',
      show: 'show car'
    },
    requests: {
      view: 'view request',
      create: 'create request',
      edit: 'edit request',
      delete: 'delete request',
      detail: 'detail request'
    },
    myRequests: {
      view: 'my view request',
      create: 'my create request',
      edit: 'my edit request',
      delete: 'my delete request',
      detail: 'my detail request',
      history: 'my request history'
    }
  };
  
  const resourceActions = actionMappings[resource] || {};
  const accessibleActions = {};
  
  Object.entries(resourceActions).forEach(([action, permission]) => {
    accessibleActions[action] = hasPermission(userPermissions, permission, userRole);
  });
  
  return accessibleActions;
};
