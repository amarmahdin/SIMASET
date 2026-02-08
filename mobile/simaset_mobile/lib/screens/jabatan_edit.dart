import 'package:flutter/material.dart';
import '../services/api.dart';

class JabatanEditScreen extends StatefulWidget {
  final String jabatanId;
  const JabatanEditScreen({super.key, required this.jabatanId});

  @override
  State<JabatanEditScreen> createState() => _JabatanEditScreenState();
}

class _JabatanEditScreenState extends State<JabatanEditScreen> {
  final _formKey = GlobalKey<FormState>();
  final _nameCtrl = TextEditingController();
  final _parentIdCtrl = TextEditingController();

  bool _loading = true;
  bool _submitting = false;
  Map<String, bool> _permissions = {};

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

  @override
  void initState() {
    super.initState();
    ensureApiInitialized();
    _load();
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    _parentIdCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      // Fetch role details
      final resRole = await dio.get('/roles/${widget.jabatanId}');
      final roleData = resRole.data as Map<String, dynamic>;

      _nameCtrl.text = (roleData['name'] ?? '').toString();
      _parentIdCtrl.text = (roleData['parent_id'] ?? '').toString();

      // Fetch permissions
      try {
        final resPerm = await dio.get('/roles/${widget.jabatanId}/permissions');
        if (resPerm.data is List) {
          final permNames = (resPerm.data as List)
              .map((e) => e.toString())
              .toList();

          // Initialize permissions map
          final Map<String, bool> perms = {};
          permissionKeyToName.forEach((key, name) {
            perms[key] = permNames.contains(name);
          });
          setState(() => _permissions = perms);
        }
      } catch (_) {
        // Initialize with all false if fetch fails
        final Map<String, bool> perms = {};
        permissionKeyToName.forEach((key, _) {
          perms[key] = false;
        });
        setState(() => _permissions = perms);
      }
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Gagal memuat data jabatan')),
        );
        Navigator.of(context).pop();
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _togglePermission(String permKey) {
    setState(() {
      _permissions[permKey] = !(_permissions[permKey] ?? false);

      // Logic for Dashboard Management permissions (sama seperti di web)
      const dashboardPerms = [
        'viewCountUsers',
        'viewCountTotalRequest',
        'viewCountCars',
        'viewCountPendingRequest',
      ];

      if (dashboardPerms.contains(permKey) && _permissions[permKey] == true) {
        _permissions['viewCountUsers'] = true;
      }
    });
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;

    // Show confirmation dialog
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Simpan Perubahan'),
        content: Text(
          'Apakah Anda yakin ingin menyimpan perubahan pada jabatan "${_nameCtrl.text.trim()}"?',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: const Text('Batal'),
          ),
          TextButton(
            onPressed: () => Navigator.of(context).pop(true),
            style: TextButton.styleFrom(
              foregroundColor: const Color(0xFF219150),
            ),
            child: const Text('Simpan'),
          ),
        ],
      ),
    );

    if (confirmed != true) return;

    setState(() => _submitting = true);
    try {
      // Update role
      await dio.patch(
        '/roles/${widget.jabatanId}',
        data: {
          'name': _nameCtrl.text.trim(),
          'parent_id': _parentIdCtrl.text.trim().isEmpty
              ? null
              : _parentIdCtrl.text.trim(),
        },
      );

      // Collect selected permissions
      final selectedPermNames = <String>[];
      _permissions.forEach((key, enabled) {
        if (enabled) {
          final permName = permissionKeyToName[key];
          if (permName != null) {
            selectedPermNames.add(permName);
          }
        }
      });

      // Update permissions
      await dio.put(
        '/roles/${widget.jabatanId}/permissions',
        data: {'permissionNames': selectedPermNames},
      );

      if (!mounted) return;
      Navigator.of(context).pop(true);
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Gagal memperbarui jabatan')),
        );
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      backgroundColor: Colors.grey[100],
      appBar: AppBar(
        title: const Text('Edit Jabatan'),
        backgroundColor: const Color(0xFF219150),
        foregroundColor: Colors.white,
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : SafeArea(
              child: SingleChildScrollView(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
                child: Form(
                  key: _formKey,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      _TextInput(label: 'Nama Jabatan', controller: _nameCtrl),
                      _TextInput(
                        label: 'Atasan (Parent ID)',
                        controller: _parentIdCtrl,
                        requiredField: false,
                      ),

                      // Permissions Section
                      const SizedBox(height: 16),
                      Text(
                        'Permissions',
                        style: theme.textTheme.titleLarge?.copyWith(
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      const SizedBox(height: 12),
                      ...permissionCategories.entries.map((entry) {
                        final categoryName = entry.key;
                        final permKeys = entry.value;
                        return Card(
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(12),
                          ),
                          margin: const EdgeInsets.only(bottom: 12),
                          child: Padding(
                            padding: const EdgeInsets.all(16.0),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  categoryName,
                                  style: theme.textTheme.titleMedium?.copyWith(
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                                const SizedBox(height: 12),
                                ...permKeys.map((permKey) {
                                  final enabled =
                                      _permissions[permKey] ?? false;
                                  final label =
                                      permissionLabels[permKey] ?? permKey;
                                  return Padding(
                                    padding: const EdgeInsets.only(bottom: 12),
                                    child: Row(
                                      children: [
                                        Expanded(
                                          child: Text(
                                            label,
                                            style: theme.textTheme.bodyMedium,
                                          ),
                                        ),
                                        Switch(
                                          value: enabled,
                                          onChanged: (val) =>
                                              _togglePermission(permKey),
                                          activeThumbColor: const Color(
                                            0xFF219150,
                                          ),
                                        ),
                                      ],
                                    ),
                                  );
                                }),
                              ],
                            ),
                          ),
                        );
                      }),

                      const SizedBox(height: 16),
                      SizedBox(
                        height: 48,
                        child: ElevatedButton.icon(
                          onPressed: _submitting ? null : _submit,
                          style: ElevatedButton.styleFrom(
                            backgroundColor: const Color(0xFF219150),
                            foregroundColor: Colors.white,
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(12),
                            ),
                          ),
                          icon: _submitting
                              ? const SizedBox(
                                  width: 18,
                                  height: 18,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                    color: Colors.white,
                                  ),
                                )
                              : const Icon(Icons.save_outlined),
                          label: const Text('Simpan Perubahan'),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
    );
  }
}

class _TextInput extends StatelessWidget {
  final String label;
  final TextEditingController controller;
  final bool requiredField;

  const _TextInput({
    required this.label,
    required this.controller,
    this.requiredField = true,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: TextFormField(
        controller: controller,
        validator: (v) {
          if (requiredField && (v == null || v.trim().isEmpty)) {
            return '$label wajib diisi';
          }
          return null;
        },
        decoration: InputDecoration(
          labelText: label,
          border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
        ),
      ),
    );
  }
}
