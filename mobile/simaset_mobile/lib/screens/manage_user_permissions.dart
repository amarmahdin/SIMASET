import 'package:flutter/material.dart';
import '../services/api.dart';

class ManageUserPermissionsScreen extends StatefulWidget {
  final String roleId;
  final String? userId; // opsional untuk fokus pada 1 user
  const ManageUserPermissionsScreen({super.key, required this.roleId, this.userId});

  @override
  State<ManageUserPermissionsScreen> createState() => _ManageUserPermissionsScreenState();
}

class _ManageUserPermissionsScreenState extends State<ManageUserPermissionsScreen> {
  bool _loading = true;
  String _roleName = '';
  List<dynamic> _users = [];
  List<String> _rolePermissions = [];
  String? _savingUserId; // 'all' untuk save all

  // Map: userId -> { permKey: bool } hanya custom (bukan dari role)
  final Map<String, Map<String, bool>> _usersPermissions = {};

  // Map permKey -> permName (harus sama dengan web/backend)
  static const Map<String, String> permissionKeyToName = {
    'viewCountUsers': 'view count users',
    'viewCountTotalRequest': 'view count total request',
    'viewCountCars': 'view count cars',
    'viewCountPendingRequest': 'view count pending request',
    'usersMenu': 'users menu',
    'editUser': 'edit user',
    'viewUsers': 'view users',
    'showUser': 'show user',
    'createUser': 'create user',
    'deleteUser': 'delete user',
    'rolesMenu': 'roles menu',
    'editRole': 'edit role',
    'viewRoles': 'view roles',
    'showRole': 'show role',
    'createRole': 'create role',
    'deleteRole': 'delete role',
    'carsMenu': 'cars menu',
    'editCar': 'edit car',
    'viewCars': 'view cars',
    'showCar': 'show car',
    'createCar': 'create car',
    'deleteCar': 'delete car',
    'requestsMenu': 'requests menu',
    'editRequest': 'edit request',
    'viewRequest': 'view request',
    'detailRequest': 'detail request',
    'createRequest': 'create request',
    'deleteRequest': 'delete request',
    'myRequestMenu': 'my request menu',
    'myCreateRequest': 'my create request',
    'myDeleteRequest': 'my delete request',
    'myViewRequest': 'my view request',
    'myEditRequest': 'my edit request',
    'myRequestHistory': 'my request history',
    'myDetailRequest': 'my detail request',
    'viewPengajuan': 'view pengajuan',
    'carCoordinatorsMenu': 'car coordinators menu',
    'viewDrivers': 'view drivers',
    'driversMenu': 'drivers menu',
    'viewDriversDashboard': 'view drivers dashboard',
  };

  // Label tampilan
  static const Map<String, String> permissionLabels = {
    'viewCountUsers': 'View Count Users',
    'viewCountTotalRequest': 'View Count Total Request',
    'viewCountCars': 'View Count Cars',
    'viewCountPendingRequest': 'View Count Pending Request',
    'usersMenu': 'Users Menu',
    'editUser': 'Edit User',
    'viewUsers': 'View Users',
    'showUser': 'Show User Details',
    'createUser': 'Create User',
    'deleteUser': 'Delete User',
    'rolesMenu': 'Roles Menu',
    'editRole': 'Edit Role',
    'viewRoles': 'View Roles',
    'showRole': 'Show Role Details',
    'createRole': 'Create Role',
    'deleteRole': 'Delete Role',
    'carsMenu': 'Cars Menu',
    'editCar': 'Edit Car',
    'viewCars': 'View Cars',
    'showCar': 'Show Car Details',
    'createCar': 'Create Car',
    'deleteCar': 'Delete Car',
    'requestsMenu': 'Requests Menu',
    'editRequest': 'Edit Request',
    'viewRequest': 'View Request',
    'detailRequest': 'View Request Details',
    'createRequest': 'Create Request',
    'deleteRequest': 'Delete Request',
    'myRequestMenu': 'My Request Menu',
    'myCreateRequest': 'Create My Request',
    'myDeleteRequest': 'Delete My Request',
    'myViewRequest': 'View My Request',
    'myEditRequest': 'Edit My Request',
    'myRequestHistory': 'My Request History',
    'myDetailRequest': 'View My Request Details',
    'viewPengajuan': 'View Pengajuan',
    'carCoordinatorsMenu': 'Car Coordinators Menu',
    'viewDrivers': 'View Drivers',
    'driversMenu': 'Drivers Menu',
    'viewDriversDashboard': 'View Drivers Dashboard',
  };

  static const Map<String, List<String>> permissionCategories = {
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
    'Car Coordinators Management': [
      'carCoordinatorsMenu',
      'viewDrivers',
    ],
    'Drivers Management': [
      'driversMenu',
      'viewDriversDashboard',
    ],
  };

  @override
  void initState() {
    super.initState();
    ensureApiInitialized();
    _fetchAll();
  }

  Future<void> _fetchAll() async {
    setState(() => _loading = true);
    try {
      // Role detail
      final roleRes = await dio.get('/roles/${widget.roleId}');
      final roleData = roleRes.data as Map<String, dynamic>;
      _roleName = (roleData['name'] ?? '').toString();

      // Role permissions
      try {
        final permRes = await dio.get('/roles/${widget.roleId}/permissions');
        if (permRes.data is List) {
          _rolePermissions = (permRes.data as List).map((e) => e.toString()).toList();
        } else {
          _rolePermissions = [];
        }
      } catch (_) {
        _rolePermissions = [];
      }

      // Users
      final usersRes = await dio.get('/users');
      List<dynamic> allUsers = (usersRes.data as List<dynamic>? ) ?? [];
      // Filter by role name
      allUsers = allUsers.where((u) {
        final rn = (u['Role']?['name'] ?? u['role']?['name'] ?? '').toString();
        return rn == _roleName;
      }).toList();
      // Optional single user
      if (widget.userId != null && widget.userId!.isNotEmpty) {
        allUsers = allUsers.where((u) => (u['uuid'] ?? u['id'] ?? '').toString() == widget.userId).toList();
      }
      _users = allUsers;

      // Per-user custom permissions
      _usersPermissions.clear();
      for (final user in _users) {
        final uid = (user['uuid'] ?? user['id'] ?? '').toString();
        Map<String, bool> userPerms = {};
        try {
          final res = await dio.get('/users/$uid/permissions');
          final names = res.data is List ? (res.data as List).map((e) => e.toString()).toList() : <String>[];
          // custom = names - rolePermissions
          final custom = names.where((n) => !_rolePermissions.contains(n)).toList();
          permissionKeyToName.forEach((key, name) {
            userPerms[key] = custom.contains(name);
          });
        } catch (_) {
          // default false
          permissionKeyToName.forEach((key, _) { userPerms[key] = false; });
        }
        _usersPermissions[uid] = userPerms;
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  bool _isPermissionFromRole(String permKey) {
    final name = permissionKeyToName[permKey];
    if (name == null) return false;
    return _rolePermissions.contains(name);
  }

  void _toggleUserPermission(String userId, String permKey) {
    final map = _usersPermissions[userId] ?? <String, bool>{};
    final disabled = _isPermissionFromRole(permKey);
    if (disabled) return; // tidak bisa override permission dari role
    map[permKey] = !(map[permKey] ?? false);
    setState(() { _usersPermissions[userId] = map; });
  }

  Future<void> _saveUser(String userId) async {
    setState(() => _savingUserId = userId);
    try {
      final current = _usersPermissions[userId] ?? {};
      final customPermissionNames = current.entries
          .where((e) => e.value)
          .map((e) => permissionKeyToName[e.key])
          .where((name) => name != null && !_rolePermissions.contains(name))
          .map((e) => e!)
          .toList();
      await dio.put('/users/$userId/permissions', data: {'permissionNames': customPermissionNames});
      await _fetchAll();
    } finally {
      if (mounted) setState(() => _savingUserId = null);
    }
  }

  Future<void> _saveAll() async {
    setState(() => _savingUserId = 'all');
    try {
      for (final user in _users) {
        final uid = (user['uuid'] ?? user['id'] ?? '').toString();
        final current = _usersPermissions[uid] ?? {};
        final customPermissionNames = current.entries
            .where((e) => e.value)
            .map((e) => permissionKeyToName[e.key])
            .where((name) => name != null && !_rolePermissions.contains(name))
            .map((e) => e!)
            .toList();
        await dio.put('/users/$uid/permissions', data: {'permissionNames': customPermissionNames});
      }
      await _fetchAll();
    } finally {
      if (mounted) setState(() => _savingUserId = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      backgroundColor: Colors.grey[100],
      appBar: AppBar(
        title: const Text('Permissions User'),
        backgroundColor: const Color(0xFF219150),
        foregroundColor: Colors.white,
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: _fetchAll,
              child: Column(
              children: [
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
                  child: Row(
                    children: [
                      Text('Jabatan: ', style: theme.textTheme.titleSmall),
                      Text(_roleName, style: theme.textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w700)),
                      const Spacer(),
                      TextButton.icon(
                        onPressed: _savingUserId == 'all' ? null : _saveAll,
                        icon: _savingUserId == 'all' ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(Icons.save_outlined),
                        label: Text(_savingUserId == 'all' ? 'Menyimpan...' : 'Simpan'),
                      )
                    ],
                  ),
                ),
                Expanded(
                  child: ListView.builder(
                    padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
                    itemCount: _users.length,
                    itemBuilder: (ctx, i) {
                      final u = _users[i] as Map<String, dynamic>;
                      final uid = (u['uuid'] ?? u['id'] ?? '').toString();
                      final name = (u['name'] ?? '-') as String;
                      final email = (u['email'] ?? '-') as String;
                      final nip = (u['nip'] ?? u['NIP'] ?? u['no_induk'] ?? '-') as String;

                      return Card(
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                        margin: const EdgeInsets.only(bottom: 12),
                        child: Padding(
                          padding: const EdgeInsets.all(16.0),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              Row(
                                children: [
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment: CrossAxisAlignment.start,
                                      children: [
                                        Text(name, style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700)),
                                        Text('$email • ${nip.isEmpty ? 'N/A' : nip}', style: theme.textTheme.bodySmall?.copyWith(color: Colors.grey[700])),
                                      ],
                                    ),
                                  ),
                                  TextButton.icon(
                                    onPressed: _savingUserId == uid ? null : () => _saveUser(uid),
                                    icon: _savingUserId == uid ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(Icons.save_outlined),
                                    label: Text(_savingUserId == uid ? 'Menyimpan...' : 'Simpan'),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 10),
                              ...permissionCategories.entries.map((entry) {
                                final category = entry.key;
                                final permKeys = entry.value;
                                return Container(
                                  margin: const EdgeInsets.only(bottom: 8),
                                  padding: const EdgeInsets.all(12),
                                  decoration: BoxDecoration(
                                    borderRadius: BorderRadius.circular(10),
                                    border: Border.all(color: Colors.grey.shade200),
                                  ),
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text(category, style: theme.textTheme.bodyMedium?.copyWith(fontWeight: FontWeight.w600)),
                                      const SizedBox(height: 8),
                                      ...permKeys.map((permKey) {
                                        final isFromRole = _isPermissionFromRole(permKey);
                                        final checked = (isFromRole) || (_usersPermissions[uid]?[permKey] ?? false);
                                        final label = permissionLabels[permKey] ?? permKey;
                                        return Padding(
                                          padding: const EdgeInsets.only(bottom: 6),
                                          child: Row(
                                            children: [
                                              Expanded(
                                                child: Row(
                                                  children: [
                                                    Text(label, style: theme.textTheme.bodySmall?.copyWith(color: isFromRole ? Colors.grey : Colors.black87)),
                                                    if (isFromRole)
                                                      Text('  (dari jabatan)', style: theme.textTheme.labelSmall?.copyWith(color: Colors.grey)),
                                                  ],
                                                ),
                                              ),
                                              Switch(
                                                value: checked,
                                                onChanged: isFromRole ? null : (_) => _toggleUserPermission(uid, permKey),
                                                activeThumbColor: const Color(0xFF219150),
                                              ),
                                            ],
                                          ),
                                        );
                                      }),
                                    ],
                                  ),
                                );
                              }),
                            ],
                          ),
                        ),
                      );
                    },
                  ),
                ),
              ],
            ),
              ),
    );
  }
}

