import DriverStatus from "../models/DriverStatusModel.js";
import Users from "../models/UserModel.js";
import Pengajuan from "../models/PengajuanModel.js";
import Mobils from "../models/MobilModels.js";
import { Reimburse } from "../models/associations.js";
import { Op, QueryTypes } from "sequelize";

export const getDriverStatus = async (req, res) => {
  try {
    const { userId } = req.params;
    
    const driverStatus = await DriverStatus.findOne({
      where: { userId: userId },
      include: [
        {
          model: Users,
          as: 'user',
          attributes: ['uuid', 'name', 'email', 'status']
        },
        {
          model: Pengajuan,
          as: 'currentTrip',
          attributes: ['uuid', 'destination', 'start_date', 'end_date', 'status']
        }
      ]
    });

    if (!driverStatus) {
      return res.status(404).json({ msg: "Driver status not found" });
    }

    res.status(200).json(driverStatus);
  } catch (error) {
    res.status(500).json({ msg: error.message });
  }
};

export const updateDriverStatus = async (req, res) => {
  try {
    const { userId } = req.params;
    const { status, tripId, notes } = req.body;

    // Validate status
    const validStatuses = ['available', 'on_trip', 'busy', 'off_duty'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ msg: "Invalid status" });
    }

    // Check if driver exists
    const driver = await Users.findOne({
      where: { 
        uuid: userId,
        status: 'active'
      },
      include: [{
        model: require("../models/RoleModel.js").default,
        as: 'Role',
        where: { name: 'Driver' }
      }]
    });

    if (!driver) {
      return res.status(404).json({ msg: "Driver not found or inactive" });
    }

    // Update or create driver status
    const [driverStatus, created] = await DriverStatus.upsert({
      userId: userId,
      status: status,
      currentTripId: tripId || null,
      notes: notes || null,
      lastUpdate: new Date()
    });

    // If status is 'on_trip' and tripId provided, update pengajuan status
    if (status === 'on_trip' && tripId) {
      await Pengajuan.update(
        { status: 'on_trip' },
        { where: { uuid: tripId } }
      );
    }

    // If status is 'available', clear current trip
    if (status === 'available') {
      await DriverStatus.update(
        { currentTripId: null },
        { where: { userId: userId } }
      );
    }

    // Emit WebSocket event for real-time updates
    const io = req.app.get('io');
    if (io) {
      // Send to specific driver
      io.to(`user-${userId}`).emit('driver-status-updated', {
        userId: userId,
        status: status,
        tripId: tripId,
        timestamp: new Date(),
        notes: notes
      });
      
      // Send to admin roles for monitoring
      io.to('Human Resource Development').emit('driver-status-updated', {
        userId: userId,
        status: status,
        tripId: tripId,
        timestamp: new Date(),
        notes: notes,
        driverName: driver.name
      });
      
      io.to('Administrator').emit('driver-status-updated', {
        userId: userId,
        status: status,
        tripId: tripId,
        timestamp: new Date(),
        notes: notes,
        driverName: driver.name
      });
      
      io.to('Superadmin').emit('driver-status-updated', {
        userId: userId,
        status: status,
        tripId: tripId,
        timestamp: new Date(),
        notes: notes,
        driverName: driver.name
      });
      
    }

    res.status(200).json({
      msg: "Driver status updated successfully",
      data: driverStatus
    });
  } catch (error) {
    res.status(500).json({ msg: error.message });
  }
};

export const getAvailableDrivers = async (req, res) => {
  try {
    const availableDrivers = await DriverStatus.findAll({
      where: { status: 'available' },
      include: [
        {
          model: Users,
          as: 'user',
          attributes: ['uuid', 'name', 'email', 'no_hp', 'status'],
          where: { status: 'active' },
          include: [{
            model: require("../models/RoleModel.js").default,
            as: 'Role',
            where: { name: 'Driver' },
            attributes: ['name']
          }]
        }
      ]
    });

    res.status(200).json(availableDrivers);
  } catch (error) {
    res.status(500).json({ msg: error.message });
  }
};

export const getAllDriverStatuses = async (req, res) => {
  try {
    const allDriverStatuses = await DriverStatus.findAll({
      include: [
        {
          model: Users,
          as: 'user',
          attributes: ['uuid', 'name', 'email', 'no_hp', 'status'],
          include: [{
            model: require("../models/RoleModel.js").default,
            as: 'Role',
            where: { name: 'Driver' },
            attributes: ['name']
          }]
        },
        {
          model: Pengajuan,
          as: 'currentTrip',
          attributes: ['uuid', 'destination', 'start_date', 'end_date', 'status']
        }
      ],
      order: [['lastUpdate', 'DESC']]
    });

    res.status(200).json(allDriverStatuses);
  } catch (error) {
    res.status(500).json({ msg: error.message });
  }
};

export const initializeDriverStatus = async (req, res) => {
  try {
    const { userId } = req.params;

    // Check if driver exists and is active
    const driver = await Users.findOne({
      where: { 
        uuid: userId,
        status: 'active'
      },
      include: [{
        model: require("../models/RoleModel.js").default,
        as: 'Role',
        where: { name: 'Driver' }
      }]
    });

    if (!driver) {
      return res.status(404).json({ msg: "Driver not found or inactive" });
    }

    // Check if driver status already exists
    const existingStatus = await DriverStatus.findOne({
      where: { userId: userId }
    });

    if (existingStatus) {
      return res.status(400).json({ msg: "Driver status already exists" });
    }

    // Create initial driver status
    const driverStatus = await DriverStatus.create({
      userId: userId,
      status: 'available',
      currentTripId: null,
      notes: 'Initialized',
      lastUpdate: new Date()
    });

    res.status(201).json({
      msg: "Driver status initialized successfully",
      data: driverStatus
    });
  } catch (error) {
    res.status(500).json({ msg: error.message });
  }
};

export const getDriverStats = async (req, res) => {
  try {
    const { userId } = req.params;

    // Get total trips (only returned/completed/finished trips - completed journeys)
    const totalTrips = await Pengajuan.count({
      where: {
        driver_id: userId,
        status: {
          [Op.in]: ['returned', 'completed', 'finished']
        }
      }
    });

    // Get active trips (borrowed status)
    const activeTrips = await Pengajuan.count({
      where: {
        driver_id: userId,
        status: 'borrowed'
      }
    });

    // Get current active trip (borrowed status)
    const currentActiveTrip = await Pengajuan.findOne({
      where: {
        driver_id: userId,
        status: 'borrowed'
      }
    });

    // Get total reimburse ONLY for current active trip (borrowed status)
    const sequelize = req.app.get('sequelize');
    let totalReimburse = 0;
    let pendingReimburse = 0;

    try {
      if (currentActiveTrip) {
        // Only calculate reimburse if there's an active trip
        if (sequelize) {
          const totalResults = await sequelize.query(
            `SELECT 
              SUM(COALESCE(r.approved_amount, r.amount)) as total
             FROM reimburses r
             INNER JOIN pengajuan p ON r.trip_id = p.uuid
             WHERE r.driver_id = :driverId 
             AND r.status = 'approved'
             AND p.status = 'borrowed'
             AND p.driver_id = :driverId`,
            {
              replacements: { driverId: userId },
              type: QueryTypes.SELECT
            }
          );
          
          if (totalResults && totalResults.length > 0 && totalResults[0].total) {
            totalReimburse = parseFloat(totalResults[0].total) || 0;
          } else {
            // Fallback: use amount with JOIN
            const approvedReimburse = await Reimburse.sum('amount', {
              include: [{
                model: Pengajuan,
                as: 'trip',
                where: {
                  driver_id: userId,
                  status: 'borrowed'
                },
                required: true
              }],
              where: {
                driver_id: userId,
                status: 'approved'
              }
            });
            totalReimburse = approvedReimburse || 0;
          }
          
          // Get pending reimburse count ONLY for active trip
          pendingReimburse = await Reimburse.count({
            include: [{
              model: Pengajuan,
              as: 'trip',
              where: {
                driver_id: userId,
                status: 'borrowed'
              },
              required: true
            }],
            where: {
              driver_id: userId,
              status: 'pending'
            }
          });
        } else {
          // Fallback: use amount with JOIN
          const approvedReimburse = await Reimburse.sum('amount', {
            include: [{
              model: Pengajuan,
              as: 'trip',
              where: {
                driver_id: userId,
                status: 'borrowed'
              },
              required: true
            }],
            where: {
              driver_id: userId,
              status: 'approved'
            }
          });
          totalReimburse = approvedReimburse || 0;
          
          pendingReimburse = await Reimburse.count({
            include: [{
              model: Pengajuan,
              as: 'trip',
              where: {
                driver_id: userId,
                status: 'borrowed'
              },
              required: true
            }],
            where: {
              driver_id: userId,
              status: 'pending'
            }
          });
        }
      }
      // If there is no active trip, totals remain 0
    } catch (reimburseError) {
      console.error('[getDriverStats] Reimburse calculation error:', reimburseError?.message || reimburseError);
      totalReimburse = 0;
      pendingReimburse = 0;
    }

    // Get recent trips (active trips - pending, approved, borrowed)
    const recentTrips = await Pengajuan.findAll({
      where: {
        driver_id: userId,
        status: {
          [Op.notIn]: ['returned', 'completed', 'finished']
        }
      },
      include: [{
        model: Users,
        as: 'user',
        attributes: ['name']
      }, {
        model: Mobils,
        as: 'mobil',
        attributes: ['no_polisi', 'nama', 'merk']
      }],
      order: [['createdAt', 'DESC']],
      limit: 5
    });

    // Get current trip if driver is on trip
    let currentTrip = null;
    const currentTripData = await Pengajuan.findOne({
      where: {
        driver_id: userId,
        status: 'borrowed'
      },
      include: [{
        model: Users,
        as: 'user',
        attributes: ['name']
      }, {
        model: Mobils,
        as: 'mobil',
        attributes: ['no_polisi', 'nama', 'merk']
      }]
    });

    if (currentTripData) {
      currentTrip = currentTripData;
    }

    // Determine driver status based on actual conditions
    let driverStatus = 'available'; // Default status
    
    if (currentTrip) {
      // If driver has a current trip, they are on_trip
      driverStatus = 'on_trip';
    } else {
      // Check if driver has any pending, approved, or borrowed trips
      const pendingOrApprovedTrips = await Pengajuan.count({
        where: {
          driver_id: userId,
          status: {
            [Op.in]: ['pending', 'approved', 'borrowed']
          }
        }
      });
      
      if (pendingOrApprovedTrips > 0) {
        driverStatus = 'busy';
      } else {
        driverStatus = 'available';
      }
    }

    const stats = {
      status: driverStatus,
      totalTrips,
      activeTrips,
      totalReimburse,
      pendingReimburse,
      recentTrips,
      currentTrip
    };

    res.status(200).json(stats);
  } catch (error) {
    console.error('[getDriverStats] Unexpected error:', error);
    res.status(500).json({ msg: error.message });
  }
};

export const getDriverHistory = async (req, res) => {
  try {
    const { userId } = req.params;

    // Get all trips where driver is assigned (completed trips)
    const driverHistory = await Pengajuan.findAll({
      where: {
        driver_id: userId,
        status: {
          [Op.in]: ['returned', 'completed', 'finished']
        }
      },
      include: [{
        model: Users,
        as: 'user',
        attributes: ['name', 'email']
      }, {
        model: Mobils,
        as: 'mobil',
        attributes: ['no_polisi', 'nama', 'merk']
      }],
      order: [['returned_at', 'DESC'], ['createdAt', 'DESC']]
    });

    res.status(200).json(driverHistory);
  } catch (error) {
    res.status(500).json({ msg: error.message });
  }
};

// Get all trips for admin view (including returned trips)
export const getAllDriverTrips = async (req, res) => {
  try {
    const { userId } = req.params;
    

    // Get active trips for this driver (exclude returned, completed, finished)
    const activeTrips = await Pengajuan.findAll({
      where: {
        driver_id: userId,
        status: {
          [Op.notIn]: ['returned', 'completed', 'finished']
        }
      },
      include: [{
        model: Users,
        as: 'user',
        attributes: ['name']
      }, {
        model: Mobils,
        as: 'mobil',
        attributes: ['no_polisi', 'nama', 'merk']
      }],
      order: [['createdAt', 'DESC']],
      limit: 10
    });


    res.json({
      success: true,
      data: activeTrips
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error getting active driver trips',
      error: error.message
    });
  }
};
