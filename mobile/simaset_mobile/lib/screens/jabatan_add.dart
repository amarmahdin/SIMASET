import 'package:flutter/material.dart';
import '../services/api.dart';

class JabatanAddScreen extends StatefulWidget {
  const JabatanAddScreen({super.key});

  @override
  State<JabatanAddScreen> createState() => _JabatanAddScreenState();
}

class _JabatanAddScreenState extends State<JabatanAddScreen> {
  final _formKey = GlobalKey<FormState>();
  final _nameCtrl = TextEditingController();
  final _parentIdCtrl = TextEditingController();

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
    // Initialize all permissions to false
    _permissions = {};
    permissionKeyToName.forEach((key, _) {
      _permissions[key] = false;
    });
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    _parentIdCtrl.dispose();
    super.dispose();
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
        title: const Text('Tambah Jabatan'),
        content: Text(
          'Apakah Anda yakin ingin menambahkan jabatan "${_nameCtrl.text.trim()}"?',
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
            child: const Text('Tambah'),
          ),
        ],
      ),
    );

    if (confirmed != true) return;

    setState(() => _submitting = true);
    try {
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

      final res = await dio.post(
        '/roles',
        data: {
          'name': _nameCtrl.text.trim(),
          'description': null,
          'parent_id': _parentIdCtrl.text.trim().isEmpty
              ? null
              : _parentIdCtrl.text.trim(),
          'permissionNames': selectedPermNames,
        },
      );

      if (!mounted) return;
      if (res.statusCode == 201 || res.statusCode == 200) {
        Navigator.of(context).pop(true);
      } else {
        final msg = res.data is Map && res.data['msg'] != null
            ? res.data['msg']
            : 'Gagal menambahkan jabatan';
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(msg)));
      }
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(const SnackBar(content: Text('Gagal konek ke server')));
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
        title: const Text('Tambah Jabatan'),
        backgroundColor: const Color(0xFF219150),
        foregroundColor: Colors.white,
      ),
      body: SafeArea(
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
                            final enabled = _permissions[permKey] ?? false;
                            final label = permissionLabels[permKey] ?? permKey;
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
                                    activeThumbColor: const Color(0xFF219150),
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
                    label: const Text('Simpan'),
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
