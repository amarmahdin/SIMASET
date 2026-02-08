import 'package:flutter/material.dart';
import '../services/api.dart';
import 'jabatan_edit.dart';
import 'manage_user_permissions.dart';

class JabatanDetailScreen extends StatefulWidget {
  final String jabatanId;
  const JabatanDetailScreen({super.key, required this.jabatanId});

  @override
  State<JabatanDetailScreen> createState() => _JabatanDetailScreenState();
}

class _JabatanDetailScreenState extends State<JabatanDetailScreen> {
  bool _loading = true;
  Map<String, dynamic>? _jabatan;
  List<String> _permissions = [];
  List<dynamic> _users = [];
  bool _usersLoading = false;

  @override
  void initState() {
    super.initState();
    ensureApiInitialized();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      // Fetch role details
      final resRole = await dio.get('/roles/${widget.jabatanId}');
      if (!mounted) return;
      setState(() => _jabatan = (resRole.data as Map<String, dynamic>?));

      // Fetch permissions
      try {
        final resPerm = await dio.get('/roles/${widget.jabatanId}/permissions');
        if (mounted && resPerm.data is List) {
          setState(
            () => _permissions = (resPerm.data as List)
                .map((e) => e.toString())
                .toList(),
          );
        }
      } catch (_) {}

      // Fetch users dengan jabatan ini
      if (mounted) {
        setState(() => _usersLoading = true);
        try {
          final resUsers = await dio.get('/users');
          if (resUsers.data is List) {
            final allUsers = resUsers.data as List<dynamic>;
            final roleName = _jabatan?['name'] ?? '';
            final filteredUsers = allUsers.where((user) {
              final userRole =
                  user['Role']?['name'] ?? user['role']?['name'] ?? '';
              return userRole == roleName;
            }).toList();
            if (mounted) {
              setState(() => _users = filteredUsers);
            }
          }
        } catch (_) {}
      }
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Gagal memuat detail jabatan')),
        );
      }
    } finally {
      if (mounted) {
        setState(() {
          _loading = false;
          _usersLoading = false;
        });
      }
    }
  }

  // Permission mapping (sama seperti di web)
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
    'Car Coordinators Management': ['carCoordinatorsMenu', 'viewDrivers'],
    'Drivers Management': ['driversMenu', 'viewDriversDashboard'],
  };

  bool _hasPermission(String permKey) {
    final permName = permissionKeyToName[permKey] ?? '';
    return _permissions.contains(permName);
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    if (_loading) {
      return Scaffold(
        backgroundColor: Colors.grey[100],
        appBar: AppBar(
          title: const Text('Detail Jabatan'),
          backgroundColor: const Color(0xFF219150),
          foregroundColor: Colors.white,
        ),
        body: const Center(child: CircularProgressIndicator()),
      );
    }
    if (_jabatan == null) {
      return Scaffold(
        backgroundColor: Colors.grey[100],
        appBar: AppBar(
          title: const Text('Detail Jabatan'),
          backgroundColor: const Color(0xFF219150),
          foregroundColor: Colors.white,
        ),
        body: const Center(child: Text('Jabatan tidak ditemukan')),
      );
    }

    final name = (_jabatan!['name'] ?? '-') as String;
    final description = (_jabatan!['description'] ?? '-') as String;
    final parentId = (_jabatan!['parent_id'] ?? '') as String;

    return Scaffold(
      backgroundColor: Colors.grey[100],
      appBar: AppBar(
        title: const Text('Detail Jabatan'),
        backgroundColor: const Color(0xFF219150),
        foregroundColor: Colors.white,
        actions: [
          IconButton(
            onPressed: () async {
              final updated = await Navigator.of(context).push<bool>(
                MaterialPageRoute(
                  builder: (_) =>
                      JabatanEditScreen(jabatanId: widget.jabatanId),
                ),
              );
              if (updated == true && mounted) _load();
            },
            icon: const Icon(Icons.edit_rounded),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _load,
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Center(
                child: CircleAvatar(
                  radius: 44,
                  backgroundColor: const Color(
                    0xFF219150,
                  ).withValues(alpha: 0.15),
                  child: const Icon(
                    Icons.badge_rounded,
                    size: 44,
                    color: Color(0xFF219150),
                  ),
                ),
              ),
              const SizedBox(height: 16),
              Center(
                child: Text(
                  name,
                  style: theme.textTheme.titleLarge?.copyWith(
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              const SizedBox(height: 16),
              Card(
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(16),
                ),
                child: Padding(
                  padding: const EdgeInsets.all(16.0),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Informasi Jabatan',
                        style: theme.textTheme.titleMedium?.copyWith(
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      const SizedBox(height: 12),
                      _InfoRow(
                        icon: Icons.badge_outlined,
                        label: 'Nama Jabatan',
                        value: name,
                      ),
                      if (description.isNotEmpty && description != '-')
                        _InfoRow(
                          icon: Icons.description_outlined,
                          label: 'Deskripsi',
                          value: description,
                        ),
                      if (parentId.isNotEmpty)
                        _InfoRow(
                          icon: Icons.supervised_user_circle_outlined,
                          label: 'Atasan',
                          value: parentId,
                        ),
                    ],
                  ),
                ),
              ),

              // Section: Users dengan Jabatan ini
              const SizedBox(height: 16),
              Card(
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(16),
                ),
                child: Padding(
                  padding: const EdgeInsets.all(16.0),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Pengguna dengan Jabatan Ini',
                        style: theme.textTheme.titleMedium?.copyWith(
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      const SizedBox(height: 12),
                      _usersLoading
                          ? const Center(
                              child: Padding(
                                padding: EdgeInsets.all(16.0),
                                child: CircularProgressIndicator(),
                              ),
                            )
                          : _users.isEmpty
                          ? Padding(
                              padding: const EdgeInsets.all(16.0),
                              child: Center(
                                child: Text(
                                  'Tidak ada pengguna dengan jabatan ini',
                                  style: theme.textTheme.bodyMedium?.copyWith(
                                    color: Colors.grey,
                                  ),
                                ),
                              ),
                            )
                          : ListView.separated(
                              shrinkWrap: true,
                              physics: const NeverScrollableScrollPhysics(),
                              itemCount: _users.length,
                              separatorBuilder: (_, __) =>
                                  const Divider(height: 1),
                              itemBuilder: (ctx, index) {
                                final user =
                                    _users[index] as Map<String, dynamic>;
                                final userId =
                                    (user['uuid'] ??
                                            user['id'] ??
                                            user['userId'] ??
                                            '')
                                        .toString();
                                final userName =
                                    (user['name'] ?? '-') as String;
                                final userNip = (user['nip'] ?? '-') as String;
                                final userEmail =
                                    (user['email'] ?? '-') as String;
                                final userStatus =
                                    (user['status'] ?? 'active') as String;
                                return ListTile(
                                  dense: true,
                                  contentPadding: const EdgeInsets.symmetric(
                                    horizontal: 8,
                                    vertical: 4,
                                  ),
                                  leading: CircleAvatar(
                                    radius: 20,
                                    backgroundColor: const Color(
                                      0xFF219150,
                                    ).withValues(alpha: 0.15),
                                    child: const Icon(
                                      Icons.person,
                                      size: 18,
                                      color: Color(0xFF219150),
                                    ),
                                  ),
                                  title: Text(
                                    userName,
                                    style: theme.textTheme.bodyMedium?.copyWith(
                                      fontWeight: FontWeight.w600,
                                    ),
                                  ),
                                  subtitle: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      if (userNip.isNotEmpty && userNip != '-')
                                        Text(
                                          'NIP: $userNip',
                                          style: theme.textTheme.bodySmall,
                                        ),
                                      Text(
                                        userEmail,
                                        style: theme.textTheme.bodySmall,
                                      ),
                                    ],
                                  ),
                                  trailing: Row(
                                    mainAxisSize: MainAxisSize.min,
                                    children: [
                                      Container(
                                        padding: const EdgeInsets.symmetric(
                                          horizontal: 8,
                                          vertical: 4,
                                        ),
                                        decoration: BoxDecoration(
                                          color:
                                              userStatus.toLowerCase() ==
                                                  'active'
                                              ? Colors.green.withValues(
                                                  alpha: 0.15,
                                                )
                                              : Colors.grey.withValues(
                                                  alpha: 0.15,
                                                ),
                                          borderRadius: BorderRadius.circular(
                                            12,
                                          ),
                                        ),
                                        child: Text(
                                          userStatus,
                                          style: TextStyle(
                                            color:
                                                userStatus.toLowerCase() ==
                                                    'active'
                                                ? Colors.green.shade700
                                                : Colors.grey.shade700,
                                            fontSize: 11,
                                            fontWeight: FontWeight.w600,
                                          ),
                                        ),
                                      ),
                                      const SizedBox(width: 8),
                                      InkWell(
                                        onTap: userId.isNotEmpty
                                            ? () async {
                                                await Navigator.of(
                                                  context,
                                                ).push(
                                                  MaterialPageRoute(
                                                    builder: (_) =>
                                                        ManageUserPermissionsScreen(
                                                          roleId:
                                                              widget.jabatanId,
                                                          userId: userId,
                                                        ),
                                                  ),
                                                );
                                                if (mounted) _load();
                                              }
                                            : null,
                                        borderRadius: BorderRadius.circular(20),
                                        child: Container(
                                          padding: const EdgeInsets.all(8),
                                          child: Icon(
                                            Icons.security,
                                            color: userId.isNotEmpty
                                                ? const Color(0xFF219150)
                                                : Colors.grey.shade400,
                                            size: 20,
                                          ),
                                        ),
                                      ),
                                    ],
                                  ),
                                );
                              },
                            ),
                    ],
                  ),
                ),
              ),

              // Section: Permissions
              const SizedBox(height: 16),
              Card(
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(16),
                ),
                child: Padding(
                  padding: const EdgeInsets.all(16.0),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Permissions',
                        style: theme.textTheme.titleMedium?.copyWith(
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      const SizedBox(height: 12),
                      ...permissionCategories.entries.map((entry) {
                        final categoryName = entry.key;
                        final permKeys = entry.value;
                        return Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Padding(
                              padding: const EdgeInsets.only(bottom: 8),
                              child: Text(
                                categoryName,
                                style: theme.textTheme.bodyLarge?.copyWith(
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ),
                            ...permKeys.map((permKey) {
                              final enabled = _hasPermission(permKey);
                              final label =
                                  permissionLabels[permKey] ?? permKey;
                              return Padding(
                                padding: const EdgeInsets.only(bottom: 8),
                                child: Row(
                                  children: [
                                    Expanded(
                                      child: Text(
                                        label,
                                        style: theme.textTheme.bodySmall,
                                      ),
                                    ),
                                    Switch(
                                      value: enabled,
                                      onChanged: null, // Disabled (read-only)
                                      activeThumbColor: const Color(0xFF219150),
                                    ),
                                  ],
                                ),
                              );
                            }),
                            const SizedBox(height: 12),
                          ],
                        );
                      }),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _InfoRow extends StatelessWidget {
  final IconData icon;
  final String label;
  final String value;
  const _InfoRow({
    required this.icon,
    required this.label,
    required this.value,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    const double labelWidth = 140;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, color: const Color(0xFF219150)),
          const SizedBox(width: 12),
          SizedBox(
            width: labelWidth,
            child: Text(
              label,
              style: theme.textTheme.bodyMedium?.copyWith(
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              value,
              textAlign: TextAlign.right,
              style: theme.textTheme.bodyMedium,
            ),
          ),
        ],
      ),
    );
  }
}
