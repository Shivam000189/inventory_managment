import { useApp } from '../../dashboard/context/AppContext'
import SalesReturnsPage from './SalesReturnsPage.jsx'
import PurchaseReturnsPage from './PurchaseReturnsPage.jsx'

export default function ReturnsPage(props) {
  const { currentUser, business } = useApp()
  const mergedProps = {
    ...props,
    account: props.account || currentUser || {},
    business: props.business || business || {},
  }
  return props.purchase ? <PurchaseReturnsPage {...mergedProps} /> : <SalesReturnsPage {...mergedProps} />
}
