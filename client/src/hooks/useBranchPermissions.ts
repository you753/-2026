import { useQuery } from '@tanstack/react-query';

interface BranchPermission {
  id: number;
  branch_id: number;
  section_id: string;
  is_enabled: boolean;
}

export function useBranchPermissions(branchId: number) {
  const { data: permissions = [], isLoading: loading } = useQuery<BranchPermission[]>({
    queryKey: [`/api/branches/${branchId}/permissions`],
    enabled: !!branchId,
  });

  const isSectionEnabled = (sectionId: string): boolean => {
    const permission = permissions.find(p => p.section_id === sectionId);
    return permission ? permission.is_enabled : true;
  };

  const isPermissionEnabled = (sectionId: string, _permissionId?: string): boolean => {
    return isSectionEnabled(sectionId);
  };

  const hasAction = (sectionId: string, _permissionId?: string, _action?: string): boolean => {
    return isSectionEnabled(sectionId);
  };

  return {
    permissions,
    loading,
    isSectionEnabled,
    isPermissionEnabled,
    hasAction,
  };
}
