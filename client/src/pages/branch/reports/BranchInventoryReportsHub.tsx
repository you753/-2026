import React, { useState } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Package, ArrowLeftRight, BarChart3 } from 'lucide-react';
import BranchTransfersReport from './BranchTransfersReport';
import BranchInventoryMovementReport from './BranchInventoryMovementReport';

interface BranchInventoryReportsHubProps {
  branchId?: number;
}

export default function BranchInventoryReportsHub({ branchId }: BranchInventoryReportsHubProps) {
  const [activeTab, setActiveTab] = useState('inventory-movement');

  return (
    <div className="p-6 max-w-7xl mx-auto" dir="rtl">
      <div className="mb-6">
        <div className="flex items-center gap-3 mb-2">
          <div className="p-2 bg-teal-100 rounded-lg">
            <Package className="h-6 w-6 text-teal-600" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">تقارير المخزون</h1>
            <p className="text-gray-600">تقارير شاملة لحركة المخزون والتحويلات</p>
          </div>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-2 mb-6 bg-gray-100 p-1 rounded-lg">
          <TabsTrigger 
            value="inventory-movement" 
            className="data-[state=active]:bg-teal-600 data-[state=active]:text-white rounded-md transition-all"
          >
            <BarChart3 className="h-4 w-4 ml-2" />
            حركة المخزون
          </TabsTrigger>
          <TabsTrigger 
            value="transfers" 
            className="data-[state=active]:bg-teal-600 data-[state=active]:text-white rounded-md transition-all"
          >
            <ArrowLeftRight className="h-4 w-4 ml-2" />
            تحويلات المخزون
          </TabsTrigger>
        </TabsList>

        <TabsContent value="inventory-movement" className="mt-0">
          <BranchInventoryMovementReport branchId={branchId} />
        </TabsContent>

        <TabsContent value="transfers" className="mt-0">
          <BranchTransfersReport branchId={branchId} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
