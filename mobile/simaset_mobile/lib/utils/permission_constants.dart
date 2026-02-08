// Permission constants untuk Jabatan (Role) Management
// Mapping dari permission keys (camelCase) ke backend permission names (lowercase dengan spasi)

const Map<String, String> permissionKeyToName = {
  // Dashboard Management
  'viewCountUsers': 'view count users',
  'viewCountTotalRequest': 'view count total request',
  'viewCountCars': 'view count cars',
  'viewCountPendingRequest': 'view count pending request',

  // User Management
  'usersMenu': 'users menu',
  'editUser': 'edit user',
  'viewUsers': 'view users',
  'showUser': 'show user',
  'createUser': 'create user',
  'deleteUser': 'delete user',

  // Roles Management
  'rolesMenu': 'roles menu',
  'editRole': 'edit role',
  'viewRoles': 'view roles',
  'showRole': 'show role',
  'createRole': 'create role',
  'deleteRole': 'delete role',

  // Cars Management
  'carsMenu': 'cars menu',
  'editCar': 'edit car',
  'viewCars': 'view cars',
  'showCar': 'show car',
  'createCar': 'create car',
  'deleteCar': 'delete car',

  // Requests Management
  'requestsMenu': 'requests menu',
  'editRequest': 'edit request',
  'viewRequest': 'view request',
  'detailRequest': 'detail request',
  'createRequest': 'create request',
  'deleteRequest': 'delete request',

  // My Car Request Management
  'myRequestMenu': 'my request menu',
  'myCreateRequest': 'my create request',
  'myDeleteRequest': 'my delete request',
  'myViewRequest': 'my view request',
  'myEditRequest': 'my edit request',
  'myRequestHistory': 'my request history',
  'myDetailRequest': 'my detail request',
  'viewPengajuan': 'view pengajuan',

  // Car Coordinators Management
  'carCoordinatorsMenu': 'car coordinators menu',
  'viewDrivers': 'view drivers',

  // Drivers Management
  'driversMenu': 'drivers menu',
  'viewDriversDashboard': 'view drivers dashboard',
};

// Permission categories for UI grouping
const Map<String, List<String>> permissionCategories = {
  'Dashboard Management': [
    'viewCountUsers',
    'viewCountTotalRequest',
    'viewCountCars',
    'viewCountPendingRequest',
  ],
  'User Management': [
    'usersMenu',
    'editUser',
    'viewUsers',
    'showUser',
    'createUser',
    'deleteUser',
  ],
  'Roles Management': [
    'rolesMenu',
    'editRole',
    'viewRoles',
    'showRole',
    'createRole',
    'deleteRole',
  ],
  'Cars Management': [
    'carsMenu',
    'editCar',
    'viewCars',
    'showCar',
    'createCar',
    'deleteCar',
  ],
  'Requests Management': [
    'requestsMenu',
    'editRequest',
    'viewRequest',
    'detailRequest',
    'createRequest',
    'deleteRequest',
  ],
  'My Car Request Management': [
    'myRequestMenu',
    'myCreateRequest',
    'myDeleteRequest',
    'myViewRequest',
    'myEditRequest',
    'myRequestHistory',
    'myDetailRequest',
    'viewPengajuan',
  ],
  'Car Coordinators Management': ['carCoordinatorsMenu', 'viewDrivers'],
  'Drivers Management': ['driversMenu', 'viewDriversDashboard'],
};

// Helper function to get user-friendly permission labels
String getPermissionLabel(String permKey) {
  const labels = {
    // Dashboard Management
    'viewCountUsers': 'View Count Users',
    'viewCountTotalRequest': 'View Count Total Request',
    'viewCountCars': 'View Count Cars',
    'viewCountPendingRequest': 'View Count Pending Request',

    // User Management
    'usersMenu': 'Users Menu',
    'editUser': 'Edit User',
    'viewUsers': 'View Users',
    'showUser': 'Show User Details',
    'createUser': 'Create User',
    'deleteUser': 'Delete User',

    // Roles Management
    'rolesMenu': 'Roles Menu',
    'editRole': 'Edit Role',
    'viewRoles': 'View Roles',
    'showRole': 'Show Role Details',
    'createRole': 'Create Role',
    'deleteRole': 'Delete Role',

    // Cars Management
    'carsMenu': 'Cars Menu',
    'editCar': 'Edit Car',
    'viewCars': 'View Cars',
    'showCar': 'Show Car Details',
    'createCar': 'Create Car',
    'deleteCar': 'Delete Car',

    // Car Request Management
    'requestsMenu': 'Requests Menu',
    'editRequest': 'Edit Request',
    'viewRequest': 'View Request',
    'detailRequest': 'View Request Details',
    'createRequest': 'Create Request',
    'deleteRequest': 'Delete Request',

    // My Car Request Management
    'myRequestMenu': 'My Request Menu',
    'myCreateRequest': 'Create My Request',
    'myDeleteRequest': 'Delete My Request',
    'myViewRequest': 'View My Request',
    'myEditRequest': 'Edit My Request',
    'myRequestHistory': 'My Request History',
    'myDetailRequest': 'View My Request Details',
    'viewPengajuan': 'View Pengajuan',

    // Car Coordinators Management
    'carCoordinatorsMenu': 'Car Coordinators Menu',
    'viewDrivers': 'View Drivers',

    // Drivers Management
    'driversMenu': 'Drivers Menu',
    'viewDriversDashboard': 'View Drivers Dashboard',
  };
  String toTitleCase(String s) {
    if (s.isEmpty) return s;
    final spaced = s
        .replaceAllMapped(RegExp(r'([A-Z])'), (m) => ' ${m.group(0)}')
        .trim();
    return spaced
        .split(' ')
        .map(
          (w) =>
              w.isEmpty ? w : w[0].toUpperCase() + w.substring(1).toLowerCase(),
        )
        .join(' ');
  }

  return labels[permKey] ?? toTitleCase(permKey);
}
