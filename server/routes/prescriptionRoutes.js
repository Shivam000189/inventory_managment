import { Router } from 'express'
import { authenticate, requireBusiness, requireModule, requirePermission } from '../middleware/auth.js'
import * as prescriptionController from '../controllers/prescriptionController.js'

const router = Router()

router.use(authenticate, requireBusiness, requireModule('prescriptions'))

router.get('/', requirePermission('view_prescriptions'), prescriptionController.listPrescriptionsController)
router.post('/', requirePermission('manage_prescriptions'), prescriptionController.createPrescriptionController)
router.get('/:id', requirePermission('view_prescriptions'), prescriptionController.getPrescriptionController)

export default router
