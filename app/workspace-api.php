<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
function workspaceResponse(int $code, array $data=[]): never
{
    http_response_code($code);
    echo json_encode($data,JSON_THROW_ON_ERROR);
    exit;
}

if (!isset($_SESSION['csrf'],$_SESSION['auth']) || !is_string($_POST['csrf'] ?? null)
    || !hash_equals($_SESSION['csrf'],$_POST['csrf'])
    || ($_SERVER['HTTP_SEC_FETCH_SITE'] ?? 'same-origin')!=='same-origin'
    || ($_SERVER['HTTP_ORIGIN'] ?? 'https://'.$_SERVER['HTTP_HOST'])!=='https://'.$_SERVER['HTTP_HOST']) {
    workspaceResponse(403);
}
if (!in_array($_POST['action'] ?? '',['note','plan'],true)
    || !in_array($_POST['section'] ?? '',ProjectVault::SECTIONS,true)) workspaceResponse(400);
if (!checkLogin(true,false)) workspaceResponse(401);
try {
    $service=new Projects($_SESSION['auth']);
    session_write_close();
    $service->change($_POST,$result);
    workspaceResponse(200,$result);
} catch (InvalidArgumentException $e) {
    workspaceResponse(422,['message'=>$e->getMessage()]);
} catch (ProjectConflict) {
    workspaceResponse(409,['message'=>'O projeto mudou em outra aba ou foi excluído. Reabra o projeto antes de editar.']);
} catch (Throwable $e) {
    error_log('CasaPlanejada plano '.get_class($e).' '.(int)$e->getCode());
    workspaceResponse(503,['message'=>'Falha ao salvar. Confira a conexão e tente de novo.']);
}
