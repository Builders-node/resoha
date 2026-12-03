import Icon from './Icon';

/**
 * Плашка над редактором, коли адмін править чужу компанію чи ЖК: щоб було видно,
 * що зміни підуть на сторінку клієнта одразу, і чия це сторінка.
 */
export default function OnBehalfNote({ owner }: { owner?: string }) {
  return (
    <div className="on-behalf" role="note">
      <Icon name="info" size={16} />
      <span>
        {owner ? <>You are editing on behalf of <b>{owner}</b>.</> : <>You are editing on behalf of the client.</>}
        {' '}Changes go live on their page right away.
      </span>
    </div>
  );
}
