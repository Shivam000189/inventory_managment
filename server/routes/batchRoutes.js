import { Router } from 'express'
import { authenticate, requireBusiness, requireModule, requirePermission } from '../middleware/auth.js'
import * as batchController from '../controllers/batchController.js'

const router = Router()

router.use(authenticate, requireBusiness, requireModule('batches'))

router.get('/', requirePermission('view_batches'), batchController.listBatchesController)
router.get('/summary', requirePermission('view_batches'), batchController.getPharmacySummaryController)
router.post('/', requirePermission('manage_batches'), batchController.createBatchController)
router.post('/:id/dispose', requirePermission('dispose_batches'), batchController.disposeBatchController)

export default router
